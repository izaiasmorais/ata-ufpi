import json
from pathlib import Path

import modal

app = modal.App("ata-publish")
store_volume = modal.Volume.from_name("ata-store")
RUNS_DIR = Path(__file__).resolve().parent / "runs"


def read_remote(path: str) -> dict:
    return json.loads(b"".join(store_volume.read_file(path)))


@app.local_entrypoint()
def publish(run: str, title: str) -> None:
    folder = RUNS_DIR / run
    job_id = folder.name
    job = read_remote(f"/jobs/{job_id}/job.json")
    naming = json.loads((folder / "naming-direct.json").read_text())
    summaries = json.loads((folder / "summaries.json").read_text())
    reference = json.loads((folder / "reference.json").read_text()) if (folder / "reference.json").exists() else {}
    started = next((segment.get("started_at") for segment in reference.get("segments", []) if segment.get("started_at")), None)
    job.update({"title": title, "hidden": False, "status": "done"})
    if started:
        job["created_at"] = started
    files = {
        "job.json": job,
        "naming.json": naming,
        "summary.json": summaries["speaker_aware"],
    }
    staging = folder / ".publish"
    staging.mkdir(exist_ok=True)
    with store_volume.batch_upload(force=True) as batch:
        for name, data in files.items():
            local = staging / name
            local.write_text(json.dumps(data, ensure_ascii=False, indent=2))
            batch.put_file(str(local), f"/jobs/{job_id}/{name}")
    print(f"{job_id} published as '{title}'")


def senate_title(folder: Path) -> str:
    meeting = json.loads((folder / "senate_meeting.json").read_text())["DetalheReuniao"]["reuniao"]
    title = meeting["titulo"].replace(" Semipresencial", "").replace(" Presencial", "")
    return f"Senado: {meeting['colegiadoCriador']['sigla']}, {title}"


@app.local_entrypoint()
def publish_senate(runs: str) -> None:
    for run in runs.split(","):
        publish(run, senate_title(RUNS_DIR / run))


@app.local_entrypoint()
def reveal(job_ids: str) -> None:
    staging = RUNS_DIR / ".reveal"
    staging.mkdir(parents=True, exist_ok=True)
    with store_volume.batch_upload(force=True) as batch:
        for job_id in job_ids.split(","):
            job = read_remote(f"/jobs/{job_id}/job.json")
            if job.get("status") not in ("done", "error"):
                print(f"{job_id} still {job.get('status')}, skipped")
                continue
            job["hidden"] = False
            local = staging / f"{job_id}.json"
            local.write_text(json.dumps(job, ensure_ascii=False, indent=2))
            batch.put_file(str(local), f"/jobs/{job_id}/job.json")
            print(f"{job_id} visible")


@app.local_entrypoint()
def set_dates(pairs: str) -> None:
    staging = RUNS_DIR / ".dates"
    staging.mkdir(parents=True, exist_ok=True)
    with store_volume.batch_upload(force=True) as batch:
        for pair in pairs.split(","):
            job_id, day = pair.split("=")
            job = read_remote(f"/jobs/{job_id}/job.json")
            job["created_at"] = f"{day}T12:00:00-03:00"
            local = staging / f"{job_id}.json"
            local.write_text(json.dumps(job, ensure_ascii=False, indent=2))
            batch.put_file(str(local), f"/jobs/{job_id}/job.json")
            print(f"{job_id} dated {day}")
