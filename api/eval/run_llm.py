import argparse
import json
import re
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path
from statistics import mean

from dotenv import load_dotenv

from ata.judge import judge_attributions, judge_summary
from ata.merge import render_turns, speaking_time
from ata.naming import identify_speakers, names_only
from ata.rules import identify_by_rules
from ata.summary import render_summary, summarize

ROOT = Path(__file__).resolve().parents[1]
RUNS = ROOT / "runs"
STRATEGIES = ["direct", "extraction"]
VARIANTS = ["plain", "speaker_aware", "speaker_aware_gold"]
FUZZY_THRESHOLD = 0.75


def load(run: str, filename: str) -> dict | None:
    path = RUNS / run / filename
    return json.loads(path.read_text()) if path.exists() else None


def save(run: str, filename: str, data: dict) -> None:
    (RUNS / run / filename).write_text(json.dumps(data, ensure_ascii=False, indent=2))


def turns_of(run: str) -> list[dict]:
    return load(run, "transcript.json")["turns"]


TITLE_TOKENS = {
    "senador", "senadora", "deputado", "deputada", "vereador", "vereadora", "presidente", "presidenta", "doutor",
    "doutora", "professor", "professora", "ministro", "ministra", "relator", "relatora", "senhor", "senhora",
}
NULL_NAMES = {"null", "none", "nenhum", "desconhecido", "unknown"}


def tokens(name: str | None) -> set[str]:
    if not name or name.strip().lower() in NULL_NAMES:
        return set()
    plain = unicodedata.normalize("NFKD", name.lower()).encode("ascii", "ignore").decode()
    return {token for token in re.findall(r"[a-z]+", plain) if len(token) > 2 and token not in TITLE_TOKENS}


def similar(left: str, right: str) -> bool:
    return left == right or SequenceMatcher(None, left, right).ratio() >= FUZZY_THRESHOLD


def covered(subset: set[str], superset: set[str], fuzzy: bool) -> bool:
    if fuzzy:
        return all(any(similar(token, other) for other in superset) for token in subset)
    return subset <= superset


def name_matches(predicted: str | None, aliases: list[str], fuzzy: bool = True) -> bool:
    predicted_tokens = tokens(predicted)
    if not predicted_tokens:
        return False
    return any(
        covered(predicted_tokens, tokens(alias), fuzzy) or covered(tokens(alias), predicted_tokens, fuzzy)
        for alias in aliases
        if tokens(alias)
    )


def gold_aliases(gold: dict) -> dict[str, list[str]]:
    result = {}
    for label, value in gold["speakers"].items():
        if value is None:
            result[label] = []
        elif isinstance(value, str):
            result[label] = [value]
        else:
            result[label] = list(value)
    return result


def gold_names(gold: dict) -> dict[str, str | None]:
    return {label: (aliases[0] if aliases else None) for label, aliases in gold_aliases(gold).items()}


def run_naming(run: str, strategies: list[str], model: str | None, tag: str, use_candidates: bool = False) -> None:
    turns = turns_of(run)
    candidates = json.loads((RUNS / run / "participants.json").read_text()) if use_candidates else None
    for strategy in strategies:
        if strategy == "rules":
            result = identify_by_rules(turns)
        elif model:
            result = identify_speakers(turns, strategy=strategy, model=model, candidates=candidates)
        else:
            result = identify_speakers(turns, strategy=strategy, candidates=candidates)
        name = strategy + (f"-{tag}" if tag else "")
        save(run, f"naming-{name}.json", result)
        print(f"{run} {name}: {names_only(result)}")


def run_summaries(run: str) -> None:
    turns = turns_of(run)
    gold = load(run, "gold.json")
    predicted = names_only(load(run, "naming-direct.json"))
    summaries = {}
    for variant in VARIANTS:
        if variant == "plain":
            structured = summarize(turns, "plain")
        elif variant == "speaker_aware":
            structured = summarize(turns, "speaker_aware", predicted)
        elif gold:
            structured = summarize(turns, "speaker_aware", gold_names(gold))
        else:
            continue
        summaries[variant] = {"structured": structured, "text": render_summary(structured)}
        print(f"{run} {variant}: ok")
    save(run, "summaries.json", summaries)


def run_judge(run: str, samples: int) -> None:
    gold = load(run, "gold.json")
    transcript = render_turns(turns_of(run), gold_names(gold))
    summaries = load(run, "summaries.json")
    scores = {variant: judge_summary(transcript, item["text"], samples=samples) for variant, item in summaries.items()}
    save(run, "judge.json", scores)
    print(json.dumps(scores, indent=2))


def run_attribution(run: str) -> None:
    gold = load(run, "gold.json")
    transcript = render_turns(turns_of(run), gold_names(gold))
    summaries = load(run, "summaries.json")
    results = {variant: judge_attributions(transcript, item["structured"]) for variant, item in summaries.items()}
    save(run, "attribution.json", results)
    print(run, json.dumps(results, ensure_ascii=False))


def naming_metrics(run: str, strategy: str) -> dict[str, float]:
    gold = gold_aliases(load(run, "gold.json"))
    predicted = names_only(load(run, f"naming-{strategy}.json"))
    time_by_label = speaking_time(turns_of(run))
    nameable = [label for label, aliases in gold.items() if aliases]
    correct = [label for label in nameable if name_matches(predicted.get(label), gold[label])]
    strict = [label for label in nameable if name_matches(predicted.get(label), gold[label], fuzzy=False)]
    abstained = [label for label in gold if not tokens(predicted.get(label))]
    answered = [label for label in gold if tokens(predicted.get(label))]
    wrong = [label for label in answered if not name_matches(predicted.get(label), gold[label])]
    total_time = sum(time_by_label.get(label, 0.0) for label in nameable) or 1.0
    return {
        "labels": len(gold),
        "nameable": len(nameable),
        "correct": len(correct),
        "accuracy_strict": 100 * len(strict) / max(1, len(nameable)),
        "accuracy": 100 * len(correct) / max(1, len(nameable)),
        "weighted_accuracy": 100 * sum(time_by_label.get(label, 0.0) for label in correct) / total_time,
        "abstention": 100 * len(abstained) / max(1, len(gold)),
        "wrong_name_rate": 100 * len(wrong) / max(1, len(answered)),
    }


def rouge_and_bertscore(candidates: list[str], references: list[str]) -> list[dict[str, float]]:
    from bert_score import score as bert_score
    from rouge_score import rouge_scorer

    class PortugueseTokenizer:
        def tokenize(self, text: str) -> list[str]:
            return re.findall(r"\w+", unicodedata.normalize("NFC", text.lower()))

    scorer = rouge_scorer.RougeScorer(["rouge1", "rouge2", "rougeL"], tokenizer=PortugueseTokenizer())
    _, _, f1 = bert_score(candidates, references, lang="pt", verbose=False)
    results = []
    for candidate, reference, bert in zip(candidates, references, f1.tolist()):
        rouge = scorer.score(reference, candidate)
        results.append(
            {
                "rouge1": 100 * rouge["rouge1"].fmeasure,
                "rouge2": 100 * rouge["rouge2"].fmeasure,
                "rougeL": 100 * rouge["rougeL"].fmeasure,
                "bertscore": 100 * bert,
            }
        )
    return results


def report(runs: list[str], strategies: list[str]) -> None:
    naming = {strategy: [naming_metrics(run, strategy) for run in runs] for strategy in strategies}
    print("QP2 (média por reunião)")
    for strategy, items in naming.items():
        keys = ["accuracy", "weighted_accuracy", "abstention", "wrong_name_rate"]
        print(strategy, {key: round(mean(item[key] for item in items), 1) for key in keys})

    summary_rows: dict[str, list[dict[str, float]]] = {variant: [] for variant in VARIANTS}
    for run in runs:
        gold = load(run, "gold.json")
        summaries = load(run, "summaries.json") or {}
        judge = load(run, "judge.json") or {}
        variants = [variant for variant in VARIANTS if variant in summaries]
        reference = gold.get("reference_summary")
        automatic = (
            rouge_and_bertscore([summaries[v]["text"] for v in variants], [reference] * len(variants))
            if reference
            else [{} for _ in variants]
        )
        for variant, metrics in zip(variants, automatic):
            summary_rows[variant].append({**metrics, **judge.get(variant, {})})
    print("QP3 (média por reunião)")
    table = {}
    for variant, items in summary_rows.items():
        if not items:
            continue
        keys = sorted({key for item in items for key in item})
        table[variant] = {key: round(mean(item[key] for item in items if key in item), 2) for key in keys}
        print(variant, table[variant])
    (RUNS / "report.json").write_text(
        json.dumps({"naming": naming, "summaries": table, "runs": runs}, ensure_ascii=False, indent=2)
    )


def main() -> None:
    load_dotenv(ROOT.parents[1] / ".env")
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["naming", "summaries", "judge", "attribution", "report"])
    parser.add_argument("runs", nargs="+")
    parser.add_argument("--samples", type=int, default=3)
    parser.add_argument("--strategies", default=",".join(STRATEGIES))
    parser.add_argument("--model", default=None)
    parser.add_argument("--tag", default="")
    parser.add_argument("--candidates", action="store_true")
    args = parser.parse_args()
    strategies = [item for item in args.strategies.split(",") if item]
    if args.command == "report":
        report(args.runs, strategies)
        return
    for run in args.runs:
        if args.command == "naming":
            run_naming(run, strategies, args.model, args.tag, args.candidates)
        elif args.command == "summaries":
            run_summaries(run)
        elif args.command == "attribution":
            run_attribution(run)
        else:
            run_judge(run, args.samples)


if __name__ == "__main__":
    main()
