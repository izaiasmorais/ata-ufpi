import json
import subprocess
import sys
from pathlib import Path

from ata.merge import speaking_time

ROOT = Path(__file__).resolve().parents[1]
RUNS = ROOT / "runs"
AUDIO_DIR = ROOT.parents[1] / "dados" / "reunioes"
SAMPLES_PER_LABEL = 4
CLIP_SECONDS = 12.0


def clip(source: Path, start: float, target: Path) -> None:
    subprocess.run(
        ["ffmpeg", "-y", "-ss", f"{start:.2f}", "-t", f"{CLIP_SECONDS}", "-i", str(source), "-ac", "1", "-b:a", "40k", str(target)],
        check=True,
        capture_output=True,
    )


def build(group: str, target: Path) -> None:
    clips_dir = target / "clips"
    clips_dir.mkdir(parents=True, exist_ok=True)
    meetings = []
    for folder in sorted(path for path in (RUNS / group).iterdir() if (path / "transcript.json").exists()):
        turns = json.loads((folder / "transcript.json").read_text())["turns"]
        job = json.loads((folder / "job.json").read_text())
        audio = next(AUDIO_DIR.glob(f"{folder.name}.*"))
        seconds = speaking_time(turns)
        labels = []
        for label in sorted(seconds, key=lambda item: -seconds[item]):
            own = [turn for turn in turns if turn["speaker"] == label]
            longest = sorted(own, key=lambda turn: -(turn["end"] - turn["start"]))
            samples = sorted(longest[:SAMPLES_PER_LABEL], key=lambda turn: turn["start"])
            clip_name = f"{folder.name}-{label}.mp3"
            clip(audio, longest[0]["start"], clips_dir / clip_name)
            labels.append(
                {
                    "label": label,
                    "seconds": round(seconds[label]),
                    "turns": len(own),
                    "clip": f"clips/{clip_name}",
                    "samples": [{"start": round(turn["start"]), "text": turn["text"][:260]} for turn in samples],
                }
            )
        meetings.append({"id": folder.name, "minutes": round(job.get("duration", 0) / 60), "labels": labels})
        print(f"{folder.name}: {len(labels)} labels", flush=True)
    (target / "meetings.json").write_text(json.dumps({"meetings": meetings}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    build(sys.argv[1], Path(sys.argv[2]))
