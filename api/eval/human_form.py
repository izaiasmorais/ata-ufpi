import json
import random
import sys
from pathlib import Path

from eval.senate import minutes_summary

ROOT = Path(__file__).resolve().parents[1]
RUNS = ROOT / "runs"
PLATFORM_URL = "https://ata-ufpi--app.us-east.modal.run/meetings/"
KEY_FILE = RUNS / "human_eval_key.json"
TITLES = {
    "senate/senate-15003": "Senado, CTFC: 8ª Reunião Extraordinária",
    "senate/senate-14993": "Senado, CCT: 32ª Reunião Extraordinária",
    "senate/senate-15011": "Senado, CAE: 24ª Reunião Ordinária",
}


def build(runs: list[str], target: Path) -> None:
    generator = random.Random(20261129)
    meetings = []
    keys: dict[str, dict[str, str]] = {}
    for run in runs:
        folder = RUNS / run
        summaries = json.loads((folder / "summaries.json").read_text())
        reference = json.loads((folder / "reference.json").read_text()) if (folder / "reference.json").exists() else {}
        minutes = (folder / "minutes.txt").read_text() if (folder / "minutes.txt").exists() else ""
        order = ["plain", "speaker_aware"]
        generator.shuffle(order)
        meetings.append(
            {
                "id": folder.name,
                "title": TITLES.get(run, folder.name),
                "minutes": round(reference.get("duration", 0) / 60),
                "platform_url": PLATFORM_URL + folder.name,
                "reference": minutes_summary(minutes) if minutes else "",
                "summaries": {"A": summaries[order[0]]["text"], "B": summaries[order[1]]["text"]},
            }
        )
        keys[folder.name] = {"A": order[0], "B": order[1]}
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps({"meetings": meetings}, ensure_ascii=False, indent=1))
    KEY_FILE.write_text(json.dumps(keys, indent=2))
    print(f"{len(meetings)} meetings written to {target}")


if __name__ == "__main__":
    build(sys.argv[2:], Path(sys.argv[1]))
