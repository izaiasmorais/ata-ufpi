import json
from pathlib import Path

import modal

from modal_app import GPU, MODELS_DIR, STORE_DIR, gpu_base_image, models_volume, store_volume

app = modal.App("ata-experiments")
experiment_image = gpu_base_image.pip_install("pyarrow==21.0.0").add_local_python_source("ata", "modal_app")

CATNA_REPO = "nilc-nlp/CATNA-MT"
NURC_RECORDINGS = ["Merge/SP_D2_012", "Trimmed/SP_D2_055", "Merge/SP_DID_002", "Merge/SP_DID_043"]
CORAA_REPO = "Racoci/CORAA-v1.1"
CORAA_TEST_SHARDS = [f"data/test-0000{index}-of-00006.parquet" for index in range(6)]
RUNS_DIR = Path(__file__).resolve().parent / "runs"


@app.function(image=experiment_image, gpu=GPU, volumes={MODELS_DIR: models_volume}, timeout=7200)
def transcribe_coraa_shard(shard: str, limit: int = 0) -> list[dict]:
    import io

    import pyarrow.parquet as parquet
    from faster_whisper import WhisperModel, decode_audio
    from huggingface_hub import hf_hub_download

    local_path = hf_hub_download(CORAA_REPO, shard, repo_type="dataset", cache_dir=f"{MODELS_DIR}/datasets")
    table = parquet.read_table(local_path, columns=["file_path", "dataset", "speech_genre", "text", "audio"])
    model = WhisperModel("large-v3", device="cuda", compute_type="float16", download_root=f"{MODELS_DIR}/whisper")
    rows = table.to_pylist()
    if limit:
        rows = rows[:limit]
    predictions = []
    for row in rows:
        audio = decode_audio(io.BytesIO(row["audio"]["bytes"]), sampling_rate=16000)
        segments, _ = model.transcribe(audio, language="pt", beam_size=5, vad_filter=False, condition_on_previous_text=False)
        predictions.append(
            {
                "file_path": row["file_path"],
                "dataset": row["dataset"],
                "speech_genre": row["speech_genre"],
                "duration": len(audio) / 16000,
                "reference": row["text"],
                "hypothesis": " ".join(segment.text.strip() for segment in segments).strip(),
            }
        )
    return predictions


def speaker_segments(tiers: dict) -> list[dict]:
    segments = []
    for name, intervals in tiers.items():
        if not name.upper().startswith("TB-") or name.lower().endswith(("-ponto", "-punct")):
            continue
        speaker = name[3:].upper()
        for interval in intervals:
            text = interval.text.strip()
            if not text or set(text) <= set(".?!… "):
                continue
            segments.append({"start": interval.start, "end": interval.end, "speaker": speaker, "text": text})
    return sorted(segments, key=lambda item: item["start"])


@app.function(
    image=experiment_image,
    volumes={MODELS_DIR: models_volume, STORE_DIR: store_volume},
    secrets=[modal.Secret.from_dotenv(__file__)],
    timeout=7200,
    memory=8192,
)
def build_nurc_recording(path: str) -> str:
    import re

    from huggingface_hub import hf_hub_download

    from ata.textgrid import parse_textgrid

    cache = f"{MODELS_DIR}/datasets"
    audio_path = hf_hub_download(CATNA_REPO, f"{path}.wav", repo_type="dataset", cache_dir=cache)
    grid_path = hf_hub_download(CATNA_REPO, f"{path}.TextGrid", repo_type="dataset", cache_dir=cache)
    models_volume.commit()
    segments = speaker_segments(parse_textgrid(Path(grid_path).read_bytes()))
    name = Path(path).name
    job_id = "nurc-" + re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    folder = Path(STORE_DIR) / "jobs" / job_id
    folder.mkdir(parents=True, exist_ok=True)
    for stale in folder.glob("input*"):
        stale.unlink()
    (folder / "input.wav").write_bytes(Path(audio_path).read_bytes())
    reference = {
        "audio_name": name,
        "source": f"{CATNA_REPO}/{path}",
        "speech_genre": name.split("_")[1],
        "num_speakers": len({segment["speaker"] for segment in segments}),
        "duration": max(segment["end"] for segment in segments),
        "segments": segments,
    }
    (folder / "reference.json").write_text(json.dumps(reference, ensure_ascii=False, indent=2))
    store_volume.commit()
    return job_id


def download_job_files(job_id: str, target: Path, filenames: list[str]) -> None:
    target.mkdir(parents=True, exist_ok=True)
    for filename in filenames:
        try:
            data = b"".join(store_volume.read_file(f"/jobs/{job_id}/{filename}"))
        except FileNotFoundError:
            continue
        (target / filename).write_bytes(data)


@app.local_entrypoint()
def nurc(max_recordings: int = 0, oracle_speakers: bool = False, rebuild: bool = True) -> None:
    recordings = NURC_RECORDINGS[:max_recordings] if max_recordings else NURC_RECORDINGS
    if rebuild:
        job_ids = list(build_nurc_recording.map(recordings))
    else:
        job_ids = ["nurc-" + Path(path).name.lower().replace("_", "-") for path in recordings]
    print(f"{len(job_ids)} recordings ready: {job_ids}")
    process_meeting = modal.Function.from_name("ata", "process_meeting")
    calls = []
    for job_id in job_ids:
        reference = json.loads(b"".join(store_volume.read_file(f"/jobs/{job_id}/reference.json")))
        speakers = int(reference["num_speakers"]) if oracle_speakers and str(reference["num_speakers"]).isdigit() else None
        calls.append((job_id, process_meeting.spawn(job_id, speakers, False, True)))
    suffix = "oracle" if oracle_speakers else "auto"
    for job_id, call in calls:
        try:
            call.get()
        except Exception as error:
            print(f"{job_id} failed: {error!r}")
            continue
        download_job_files(job_id, RUNS_DIR / "nurc" / suffix / job_id, ["job.json", "transcript.json", "reference.json"])
        print(f"{job_id} done")


@app.local_entrypoint()
def coraa(limit: int = 0) -> None:
    output = RUNS_DIR / "coraa"
    output.mkdir(parents=True, exist_ok=True)
    target = output / ("predictions.jsonl" if not limit else f"predictions-sample-{limit}.jsonl")
    total = 0
    with target.open("w") as handle:
        for predictions in transcribe_coraa_shard.map(CORAA_TEST_SHARDS, kwargs={"limit": limit}):
            for prediction in predictions:
                handle.write(json.dumps(prediction, ensure_ascii=False) + "\n")
            total += len(predictions)
            print(f"{total} utterances written to {target}")


@app.local_entrypoint()
def meetings(folder: str, group: str = "meetings") -> None:
    sources = sorted(path for path in Path(folder).expanduser().iterdir() if path.suffix in {".m4a", ".wav", ".mp3", ".mp4"})
    with store_volume.batch_upload(force=True) as batch:
        for source in sources:
            batch.put_file(str(source), f"/jobs/{source.stem}/input{source.suffix}")
    process_meeting = modal.Function.from_name("ata", "process_meeting")
    calls = [(source.stem, process_meeting.spawn(source.stem, None, False, True, source.stem)) for source in sources]
    for job_id, call in calls:
        try:
            call.get()
        except Exception as error:
            print(f"{job_id} failed: {error!r}")
            continue
        download_job_files(job_id, RUNS_DIR / group / job_id, ["job.json", "transcript.json"])
        print(f"{job_id} done", flush=True)


@app.local_entrypoint()
def vocabulary(runs: str, target_group: str = "senate-vocab") -> None:
    import shutil

    from ata.merge import merge

    transcriber = modal.Cls.from_name("ata", "Transcriber")()
    folders = [RUNS_DIR / run for run in runs.split(",")]
    calls = []
    for folder in folders:
        names = json.loads((folder / "participants.json").read_text())
        prompt = f"Participantes da reunião: {', '.join(names)}."
        calls.append((folder, prompt, transcriber.transcribe.spawn(folder.name, prompt)))
    for folder, prompt, call in calls:
        segments = call.get()
        original = json.loads((folder / "transcript.json").read_text())
        turns = merge(segments, original["diarization"])
        target = RUNS_DIR / target_group / folder.name
        target.mkdir(parents=True, exist_ok=True)
        payload = {"segments": segments, "diarization": original["diarization"], "turns": turns}
        (target / "transcript.json").write_text(json.dumps(payload, ensure_ascii=False, indent=1, default=float))
        for name in ["gold.json", "reference.json", "job.json", "minutes.txt", "participants.json"]:
            if (folder / name).exists():
                shutil.copy(folder / name, target / name)
        print(f"{folder.name} transcribed with {prompt[:60]}…", flush=True)
