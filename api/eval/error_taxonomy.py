import json
import sys
from collections import Counter

from eval.run_llm import RUNS, gold_aliases, load, name_matches, names_only, tokens


def classify(run: str, strategy: str) -> Counter:
    gold = gold_aliases(load(run, "gold.json"))
    predicted = names_only(load(run, f"naming-{strategy}.json"))
    participants = json.loads((RUNS / run / "participants.json").read_text()) if (RUNS / run / "participants.json").exists() else []
    others = {label: [alias for other, aliases in gold.items() if other != label for alias in aliases] for label in gold}
    counts: Counter = Counter()
    for label, aliases in gold.items():
        name = predicted.get(label)
        if not aliases:
            counts["unidentifiable_abstained" if not tokens(name) else "unidentifiable_named"] += 1
            continue
        if not tokens(name):
            counts["abstained"] += 1
        elif name_matches(name, aliases, fuzzy=False):
            counts["exact"] += 1
        elif name_matches(name, aliases):
            counts["spelling"] += 1
        elif any(name_matches(name, [alias]) for alias in others[label]):
            counts["other_speaker"] += 1
        elif any(name_matches(name, [participant]) for participant in participants):
            counts["mentioned_participant"] += 1
        else:
            counts["outside_list"] += 1
    return counts


def main(strategy: str, runs: list[str]) -> None:
    total: Counter = Counter()
    for run in runs:
        counts = classify(run, strategy)
        total.update(counts)
        print(run, dict(counts))
    print("TOTAL", strategy, dict(total))
    output = RUNS / f"errors-{strategy}-{runs[0].split('/')[0]}.json"
    output.write_text(json.dumps(dict(total), indent=2))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
