import json
import re
import sys
import unicodedata

import jiwer

from eval.asr_metrics import normalize
from eval.run_llm import RUNS

HEADER = re.compile(r"(?:O SR\.|A SRA\.)[^–-]{0,200}?\)\s*[–-]\s*")


def notes_text(run: str) -> str:
    notes = json.loads((RUNS / run / "senate_notes.json").read_text())
    quarters = (notes.get("notasTaquigraficas") or notes).get("quartos") or []
    text = " ".join(quarter.get("texto", "") for quarter in quarters)
    text = re.sub(r"<[^>]+>", " ", text)
    return HEADER.sub(" ", text)


def transcript_text(folder: str, code: str) -> str:
    data = json.loads((RUNS / folder / f"senate-{code}" / "transcript.json").read_text())
    return " ".join(turn["text"] for turn in data["turns"])


def plain(text: str) -> str:
    return unicodedata.normalize("NFC", text.lower())


def name_mentions(text: str, names: list[str]) -> tuple[int, int]:
    lowered = plain(text)
    correct = 0
    for name in names:
        for token in name.split():
            if len(token) > 3 and token[0].isupper():
                correct += len(re.findall(rf"\b{re.escape(plain(token))}\b", lowered))
    return correct, len(lowered.split())


def main(codes: list[str]) -> None:
    rows = []
    for code in codes:
        run = f"senate/senate-{code}"
        reference = normalize(notes_text(run))
        names = json.loads((RUNS / run / "participants.json").read_text())
        row = {"meeting": code}
        for label, folder in (("base", "senate"), ("vocab", "senate-vocab")):
            hypothesis_raw = transcript_text(folder, code)
            row[f"wer_{label}"] = 100 * jiwer.wer(reference, normalize(hypothesis_raw))
            row[f"names_{label}"] = name_mentions(hypothesis_raw, names)[0]
        rows.append(row)
        print(
            f"{code}: WER vs notas {row['wer_base']:.1f}% -> {row['wer_vocab']:.1f}% | "
            f"menções corretas de nomes da lista {row['names_base']} -> {row['names_vocab']}"
        )
    (RUNS / "vocabulary_effect.json").write_text(json.dumps(rows, indent=2))


if __name__ == "__main__":
    main(sys.argv[1:])
