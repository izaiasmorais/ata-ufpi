import re
from dataclasses import dataclass

TIER_PATTERN = re.compile(r'item \[\d+\]:\s*class = "IntervalTier"\s*name = "(?P<name>[^"]*)"(?P<body>.*?)(?=item \[\d+\]:|\Z)', re.S)
INTERVAL_PATTERN = re.compile(r'xmin = (?P<start>[\d.]+)\s*xmax = (?P<end>[\d.]+)\s*text = "(?P<text>(?:[^"]|"")*)"', re.S)


@dataclass
class Interval:
    start: float
    end: float
    text: str


def decode(raw: bytes) -> str:
    if raw.startswith((b"\xff\xfe", b"\xfe\xff")):
        return raw.decode("utf-16")
    return raw.decode("utf-8-sig", errors="replace")


def parse_textgrid(raw: bytes) -> dict[str, list[Interval]]:
    tiers: dict[str, list[Interval]] = {}
    for tier in TIER_PATTERN.finditer(decode(raw)):
        intervals = [
            Interval(float(match["start"]), float(match["end"]), match["text"].replace('""', '"').strip())
            for match in INTERVAL_PATTERN.finditer(tier["body"])
        ]
        tiers[tier["name"]] = intervals
    return tiers
