from bisect import bisect_right
from dataclasses import asdict, dataclass, field


@dataclass
class Word:
    text: str
    start: float | None
    end: float | None


@dataclass
class SpeakerSegment:
    start: float
    end: float
    speaker: str


@dataclass
class Turn:
    speaker: str
    start: float
    end: float
    text: str
    words: list[dict] = field(default_factory=list)


UNKNOWN_SPEAKER = "SPEAKER_UNK"


def words_from_whisperx(segments: list[dict]) -> list[Word]:
    words: list[Word] = []
    for segment in segments:
        segment_words = segment.get("words") or []
        if not segment_words:
            words.append(Word(segment["text"].strip(), segment.get("start"), segment.get("end")))
            continue
        for item in segment_words:
            words.append(Word(item["word"].strip(), item.get("start"), item.get("end")))
    return [word for word in words if word.text]


class SpeakerIndex:
    def __init__(self, segments: list[SpeakerSegment]):
        self.segments = sorted(segments, key=lambda segment: segment.start)
        self.starts = [segment.start for segment in self.segments]
        self.max_length = max((segment.end - segment.start for segment in self.segments), default=0.0)

    def speaker_for(self, start: float, end: float) -> str | None:
        if not self.segments:
            return None
        overlap_by_speaker: dict[str, float] = {}
        index = bisect_right(self.starts, end) - 1
        while index >= 0 and self.starts[index] >= start - self.max_length:
            segment = self.segments[index]
            overlap = min(segment.end, end) - max(segment.start, start)
            if overlap > 0:
                overlap_by_speaker[segment.speaker] = overlap_by_speaker.get(segment.speaker, 0.0) + overlap
            index -= 1
        if overlap_by_speaker:
            return max(overlap_by_speaker, key=lambda speaker: overlap_by_speaker[speaker])
        middle = (start + end) / 2
        nearest = min(
            self.segments,
            key=lambda segment: min(abs(segment.start - middle), abs(segment.end - middle)),
        )
        return nearest.speaker


def assign_speakers(words: list[Word], segments: list[SpeakerSegment]) -> list[tuple[Word, str]]:
    index = SpeakerIndex(segments)
    labeled: list[tuple[Word, str | None]] = []
    for word in words:
        speaker = None
        if word.start is not None and word.end is not None:
            speaker = index.speaker_for(word.start, word.end)
        labeled.append((word, speaker))
    resolved: list[tuple[Word, str]] = []
    previous = None
    for position, (word, speaker) in enumerate(labeled):
        if speaker is None:
            speaker = previous or next((s for _, s in labeled[position + 1 :] if s), None) or UNKNOWN_SPEAKER
        resolved.append((word, speaker))
        previous = speaker
    return resolved


def build_turns(labeled_words: list[tuple[Word, str]]) -> list[Turn]:
    turns: list[Turn] = []
    last_time = 0.0
    for word, speaker in labeled_words:
        start = word.start if word.start is not None else last_time
        end = word.end if word.end is not None else start
        last_time = end
        timed = {"text": word.text, "start": round(start, 3), "end": round(end, 3)}
        if turns and turns[-1].speaker == speaker:
            turns[-1].text = f"{turns[-1].text} {word.text}"
            turns[-1].end = end
            turns[-1].words.append(timed)
        else:
            turns.append(Turn(speaker, start, end, word.text, [timed]))
    return turns


def merge(whisperx_segments: list[dict], diarization: list[dict]) -> list[dict]:
    words = words_from_whisperx(whisperx_segments)
    segments = [SpeakerSegment(item["start"], item["end"], item["speaker"]) for item in diarization]
    return [asdict(turn) for turn in build_turns(assign_speakers(words, segments))]


def render_turns(turns: list[dict], names: dict[str, str | None] | None = None) -> str:
    lines = []
    for turn in turns:
        label = turn["speaker"]
        if names and names.get(label):
            label = names[label]
        lines.append(f"[{label}] {turn['text']}")
    return "\n".join(lines)


def render_plain(turns: list[dict]) -> str:
    return "\n".join(turn["text"] for turn in turns)


def speaking_time(turns: list[dict]) -> dict[str, float]:
    totals: dict[str, float] = {}
    for turn in turns:
        totals[turn["speaker"]] = totals.get(turn["speaker"], 0.0) + max(0.0, turn["end"] - turn["start"])
    return totals
