from datetime import datetime, timezone

PIPELINE = ["queued", "preprocessing", "transcribing", "identifying_speakers", "summarizing"]
TRANSCRIPTION_ONLY = ["queued", "preprocessing", "transcribing"]
STAGE_ALIASES = {"transcribed": "transcribing"}
FIXED_SECONDS = {"queued": 5.0, "preprocessing": 15.0, "identifying_speakers": 60.0, "summarizing": 60.0}
TRANSCRIPTION_BASE_SECONDS = 90.0
TRANSCRIPTION_REALTIME_FACTOR = 0.12
UNKNOWN_DURATION_SECONDS = 1800.0
MAX_STAGE_FRACTION = 0.95


def parse_time(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def expected_seconds(stage: str, duration: float | None) -> float:
    if stage == "transcribing":
        return TRANSCRIPTION_BASE_SECONDS + TRANSCRIPTION_REALTIME_FACTOR * (duration or UNKNOWN_DURATION_SECONDS)
    return FIXED_SECONDS.get(stage, 30.0)


def stage_entries(job: dict) -> dict[str, dict]:
    entries: dict[str, dict] = {}
    for event in job.get("events", []):
        stage = STAGE_ALIASES.get(event.get("status", ""), event.get("status", ""))
        if stage in PIPELINE and stage not in entries:
            entries[stage] = {"started_at": event.get("at")}
    return entries


def compute_progress(job: dict, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    stages = PIPELINE if job.get("with_llm", True) else TRANSCRIPTION_ONLY
    status = STAGE_ALIASES.get(job.get("status", "queued"), job.get("status", "queued"))
    duration = job.get("duration")
    expected = {stage: expected_seconds(stage, duration) for stage in stages}
    total = sum(expected.values())
    entries = stage_entries(job)
    if status == "done":
        current_index = len(stages)
    elif status in stages:
        current_index = stages.index(status)
    else:
        current_index = 0
    completed = sum(expected[stage] for stage in stages[:current_index])
    elapsed_current = 0.0
    if status in stages:
        started = parse_time(entries.get(status, {}).get("started_at"))
        if started:
            elapsed_current = max(0.0, (now - started).total_seconds())
        completed += min(elapsed_current, expected[status] * MAX_STAGE_FRACTION)
    steps = []
    for index, stage in enumerate(stages):
        state = "done" if index < current_index else "active" if index == current_index and status != "error" else "pending"
        if status == "error" and index == current_index:
            state = "error"
        steps.append(
            {
                "stage": stage,
                "state": state,
                "started_at": entries.get(stage, {}).get("started_at"),
                "expected_seconds": round(expected[stage]),
            }
        )
    for index in range(len(steps) - 1):
        start = parse_time(steps[index]["started_at"])
        end = parse_time(steps[index + 1]["started_at"])
        if start and end and steps[index]["state"] == "done":
            steps[index]["seconds"] = round((end - start).total_seconds())
    finished = parse_time(job.get("finished_at"))
    if finished and steps and steps[-1]["state"] == "done":
        start = parse_time(steps[-1]["started_at"])
        if start:
            steps[-1]["seconds"] = round((finished - start).total_seconds())
    percent = 100.0 if status == "done" else round(100 * completed / total, 1)
    remaining = 0.0 if status in ("done", "error") else max(0.0, total - completed)
    started_at = parse_time(job.get("created_at"))
    return {
        "percent": percent,
        "stage": status,
        "stage_elapsed_seconds": round(elapsed_current),
        "eta_seconds": round(remaining),
        "elapsed_seconds": round((now - started_at).total_seconds()) if started_at and status not in ("done", "error") else None,
        "steps": steps,
    }
