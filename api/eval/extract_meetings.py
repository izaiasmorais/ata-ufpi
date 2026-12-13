import re
import subprocess
import sys
from datetime import datetime
from pathlib import Path

EXTENSIONS = {".mp4", ".mkv", ".mov", ".m4a", ".mp3", ".webm", ".wav"}
DATE_PATTERNS = [
    (re.compile(r"(\d{4})-(\d{2})-(\d{2})"), ("year", "month", "day")),
    (re.compile(r"(\d{2})-(\d{2})-(\d{4})"), ("day", "month", "year")),
    (re.compile(r"(\d{1,2}) (\d{2}) (\d{4})"), ("day", "month", "year")),
]


def meeting_date(name: str) -> datetime:
    for pattern, order in DATE_PATTERNS:
        match = pattern.search(name)
        if match:
            parts = dict(zip(order, (int(value) for value in match.groups())))
            return datetime(parts["year"], parts["month"], parts["day"])
    raise ValueError(f"no date in {name}")


def main(source: str, target: str, prefix: str) -> None:
    files = sorted(
        (path for path in Path(source).iterdir() if path.suffix.lower() in EXTENSIONS),
        key=lambda path: meeting_date(path.name),
    )
    output = Path(target)
    output.mkdir(parents=True, exist_ok=True)
    for index, path in enumerate(files, start=1):
        name = f"{prefix}-{index:02d}"
        destination = output / f"{name}.m4a"
        if not destination.exists():
            subprocess.run(
                ["ffmpeg", "-y", "-i", str(path), "-vn", "-ac", "1", "-ar", "16000", "-c:a", "aac", "-b:a", "48k", str(destination)],
                check=True,
                capture_output=True,
            )
        print(f"{name}\t{meeting_date(path.name):%Y-%m-%d}\t{destination.stat().st_size / 1e6:.1f} MB\t{path.name}", flush=True)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3])
