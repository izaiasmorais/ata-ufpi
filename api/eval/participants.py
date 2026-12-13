import json
import re
import sys
from pathlib import Path

from eval.senate import minutes_summary

ROOT = Path(__file__).resolve().parents[1]
RUNS = ROOT / "runs"
NAME_LIST = re.compile(
    r"(?:presença d[oa]s?|Presidências? d[oa]s?|presidência d[oa]s?)\s+(?:Senador(?:es|as|a)?|Senhor(?:es|as|a)?)\s+(?P<names>.+?)(?:,\s*e ainda|,\s*não-membros|\.\s|;|$)",
    re.S,
)
SPLIT = re.compile(r",\s*|\s+e\s+")


def senators_in_minutes(text: str) -> list[str]:
    names: list[str] = []
    header_words = set(re.findall(r"[A-ZÁÉÍÓÚÂÊÔÃÕÇ]+", minutes_summary(text)[:700].upper()))
    normalized = re.sub(r"\b(Dra?|Profa?)\.\s", r"\1 ", minutes_summary(text))
    for match in NAME_LIST.finditer(normalized):
        for part in SPLIT.split(match.group("names")):
            name = re.sub(r"\s+", " ", part).strip(" .")
            name = re.sub(r"^(?:dos|das|do|da)\s+Senador(?:es|as|a)?\s+", "", name)
            single_header_word = " " not in name and name.upper() in header_words
            if 2 < len(name) < 40 and name[0].isupper() and not single_header_word and name not in names:
                names.append(name)
    return names


def main(runs: list[str]) -> None:
    for run in runs:
        folder = RUNS / run
        names = senators_in_minutes((folder / "minutes.txt").read_text())
        (folder / "participants.json").write_text(json.dumps(names, ensure_ascii=False, indent=1))
        print(f"{run}: {len(names)} participants: {', '.join(names[:8])}{'…' if len(names) > 8 else ''}")


if __name__ == "__main__":
    main(sys.argv[1:])
