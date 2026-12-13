import json
import sys
from pathlib import Path
from statistics import mean

import jiwer
from pyannote.core import Annotation, Segment
from pyannote.metrics.diarization import DiarizationErrorRate

from eval.asr_metrics import normalize


def annotation(items: list[dict]) -> Annotation:
    result = Annotation()
    for index, item in enumerate(items):
        if item["end"] > item["start"]:
            result[Segment(item["start"], item["end"]), index] = item["speaker"]
    return result


def evaluate_run(folder: Path, collar: float) -> dict[str, float | str]:
    reference = json.loads((folder / "reference.json").read_text())
    transcript = json.loads((folder / "transcript.json").read_text())
    job = json.loads((folder / "job.json").read_text())
    metric = DiarizationErrorRate(collar=collar, skip_overlap=False)
    components = metric(annotation(reference["segments"]), annotation(transcript["diarization"]), detailed=True)
    total = components["total"] or 1.0
    has_text = all("text" in segment for segment in reference["segments"])
    ordered = sorted(reference["segments"], key=lambda segment: segment["start"])
    reference_text = normalize(" ".join(segment["text"] for segment in ordered)) if has_text else ""
    hypothesis_text = normalize(" ".join(turn["text"] for turn in transcript["turns"]))
    reference_speakers = len({s["speaker"] for s in reference["segments"]})
    hypothesis_speakers = len({s["speaker"] for s in transcript["diarization"]})
    timings = job.get("timings", {})
    return {
        "recording": folder.name,
        "genre": reference.get("speech_genre", ""),
        "minutes": reference["duration"] / 60,
        "der": 100 * components["diarization error rate"],
        "missed": 100 * components["missed detection"] / total,
        "false_alarm": 100 * components["false alarm"] / total,
        "confusion": 100 * components["confusion"] / total,
        "wer": 100 * jiwer.wer(reference_text, hypothesis_text) if has_text else None,
        "cer": 100 * jiwer.cer(reference_text, hypothesis_text) if has_text else None,
        "reference_speakers": reference_speakers,
        "hypothesis_speakers": hypothesis_speakers,
        "processing_seconds": timings.get("asr_and_diarization", 0.0),
    }


def main(root: str, collar: float = 0.25) -> None:
    folders = sorted(path for path in Path(root).iterdir() if (path / "transcript.json").exists())
    rows = [evaluate_run(folder, collar) for folder in folders]
    for row in rows:
        wer = f"{row['wer']:5.1f}" if row["wer"] is not None else "  n/a"
        print(
            f"{row['recording']:<28} {row['genre']:<6} {row['minutes']:6.1f}min DER={row['der']:5.1f} "
            f"(miss {row['missed']:4.1f} fa {row['false_alarm']:4.1f} conf {row['confusion']:4.1f}) "
            f"WER={wer} spk {row['reference_speakers']}/{row['hypothesis_speakers']}"
        )
    keys = ["der", "missed", "false_alarm", "confusion", "wer", "cer"]
    summary = {
        key: mean(values)
        for key in keys
        if (values := [row[key] for row in rows if row[key] is not None])
    }
    total_minutes = sum(row["minutes"] for row in rows)
    print("MEAN", {key: round(value, 2) for key, value in summary.items()}, f"{total_minutes:.0f} min")
    Path(root, "metrics.json").write_text(json.dumps({"rows": rows, "mean": summary}, indent=2))


if __name__ == "__main__":
    main(sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 0.25)
