import json
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

import jiwer
from num2words import num2words

NUMBER = re.compile(r"\d+(?:[.,]\d+)?")


def spell_numbers(text: str) -> str:
    def replace(match: re.Match) -> str:
        raw = match.group(0).replace(".", "").replace(",", ".")
        try:
            return num2words(float(raw) if "." in raw else int(raw), lang="pt_BR")
        except (ValueError, OverflowError):
            return match.group(0)

    return NUMBER.sub(replace, text)


def normalize(text: str) -> str:
    text = unicodedata.normalize("NFC", text.lower())
    text = spell_numbers(text)
    text = re.sub(r"[^\w\s]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def scores(references: list[str], hypotheses: list[str]) -> dict[str, float]:
    pairs = [(r, h) for r, h in zip(references, hypotheses) if r]
    refs = [r for r, _ in pairs]
    hyps = [h for _, h in pairs]
    return {"wer": jiwer.wer(refs, hyps) * 100, "cer": jiwer.cer(refs, hyps) * 100, "utterances": len(refs)}


def main(path: str) -> None:
    rows = [json.loads(line) for line in Path(path).read_text().splitlines() if line.strip()]
    groups: dict[str, list[dict]] = defaultdict(list)
    for row in rows:
        groups[row["dataset"]].append(row)
    groups["TOTAL"] = rows
    report = {}
    for name, items in sorted(groups.items()):
        result = scores([normalize(i["reference"]) for i in items], [normalize(i["hypothesis"]) for i in items])
        result["hours"] = sum(i["duration"] for i in items) / 3600
        report[name] = result
        print(f"{name:<14} n={result['utterances']:>6} h={result['hours']:6.2f} WER={result['wer']:6.2f} CER={result['cer']:6.2f}")
    Path(path).with_suffix(".metrics.json").write_text(json.dumps(report, indent=2))


if __name__ == "__main__":
    main(sys.argv[1])
