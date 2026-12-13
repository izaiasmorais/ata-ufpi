import json
import os
import subprocess
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

import modal

app = modal.App("ata")
secrets = [modal.Secret.from_dotenv(__file__)]
models_volume = modal.Volume.from_name("ata-models", create_if_missing=True)
store_volume = modal.Volume.from_name("ata-store", create_if_missing=True)

MODELS_DIR = "/models"
STORE_DIR = "/store"
WEB_REMOTE_DIR = "/web"
WEB_DIST = Path(__file__).resolve().parent.parent / "web" / "dist"
GPU = os.environ.get("ATA_GPU", "L4")
MODAL_MONTHLY_CREDITS = 30.0
SESSION_COOKIE = "ata_session"

gpu_base_image = (
    modal.Image.from_registry("nvidia/cuda:12.8.1-cudnn-runtime-ubuntu22.04", add_python="3.11")
    .apt_install("ffmpeg")
    .pip_install("whisperx==3.8.6")
    .env({"HF_HOME": f"{MODELS_DIR}/hf", "TORCH_HOME": f"{MODELS_DIR}/torch"})
)
gpu_image = gpu_base_image.add_local_python_source("ata", "modal_app")

cpu_image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg")
    .pip_install("fastapi[standard]==0.122.0", "httpx==0.28.1", "python-multipart==0.0.20")
    .add_local_python_source("ata", "modal_app")
)
web_image = cpu_image.add_local_dir(WEB_DIST, WEB_REMOTE_DIR) if WEB_DIST.exists() else cpu_image


def job_dir(job_id: str) -> Path:
    return Path(STORE_DIR) / "jobs" / job_id


def read_json(path: Path) -> dict | list | None:
    return json.loads(path.read_text()) if path.exists() else None


def write_json(path: Path, data: dict | list) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2, default=float))


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def update_job(job_id: str, **fields: object) -> dict:
    path = job_dir(job_id) / "job.json"
    job = read_json(path) or {"id": job_id}
    status = fields.get("status")
    if status and status != job.get("status"):
        job.setdefault("events", []).append({"status": status, "at": now_iso()})
        if status in ("done", "error"):
            job["finished_at"] = now_iso()
    job.update(fields)
    write_json(path, job)
    store_volume.commit()
    return job


@app.function(image=cpu_image, volumes={STORE_DIR: store_volume}, timeout=1800)
def preprocess(job_id: str) -> float:
    store_volume.reload()
    folder = job_dir(job_id)
    source = next(path for path in folder.iterdir() if path.name.startswith("input"))
    target = folder / "audio.wav"
    subprocess.run(
        ["ffmpeg", "-y", "-i", str(source), "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(target)],
        check=True,
        capture_output=True,
    )
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(target)],
        check=True,
        capture_output=True,
        text=True,
    )
    store_volume.commit()
    return float(probe.stdout.strip())


@app.cls(
    image=gpu_image,
    gpu=GPU,
    volumes={MODELS_DIR: models_volume, STORE_DIR: store_volume},
    secrets=secrets,
    timeout=3600,
    scaledown_window=120,
)
class Transcriber:
    @modal.enter()
    def load(self) -> None:
        import whisperx

        self.model = whisperx.load_model(
            "large-v3", "cuda", compute_type="float16", language="pt", download_root=f"{MODELS_DIR}/whisper"
        )
        self.align_model, self.align_metadata = whisperx.load_align_model(language_code="pt", device="cuda")
        models_volume.commit()

    @modal.method()
    def transcribe(self, job_id: str, initial_prompt: str | None = None) -> list[dict]:
        import dataclasses

        import whisperx

        store_volume.reload()
        audio = whisperx.load_audio(str(job_dir(job_id) / "audio.wav"))
        original = self.model.options
        if dataclasses.is_dataclass(original):
            self.model.options = dataclasses.replace(original, initial_prompt=initial_prompt)
        else:
            self.model.options = original._replace(initial_prompt=initial_prompt)
        try:
            result = self.model.transcribe(audio, batch_size=16, language="pt")
        finally:
            self.model.options = original
        aligned = whisperx.align(
            result["segments"], self.align_model, self.align_metadata, audio, "cuda", return_char_alignments=False
        )
        return json.loads(json.dumps(aligned["segments"], default=float))


@app.cls(
    image=gpu_image,
    gpu=GPU,
    volumes={MODELS_DIR: models_volume, STORE_DIR: store_volume},
    secrets=secrets,
    timeout=3600,
    scaledown_window=120,
)
class Diarizer:
    @modal.enter()
    def load(self) -> None:
        from whisperx.diarize import DiarizationPipeline

        self.pipeline = DiarizationPipeline(
            token=os.environ["HF_TOKEN"], device="cuda", cache_dir=f"{MODELS_DIR}/pyannote"
        )
        models_volume.commit()

    @modal.method()
    def diarize(self, job_id: str, num_speakers: int | None = None) -> list[dict]:
        store_volume.reload()
        frame = self.pipeline(str(job_dir(job_id) / "audio.wav"), num_speakers=num_speakers)
        return [
            {"start": float(row.start), "end": float(row.end), "speaker": str(row.speaker)}
            for row in frame.itertuples()
        ]


@app.function(image=cpu_image, volumes={STORE_DIR: store_volume}, secrets=secrets, timeout=7200)
def process_meeting(
    job_id: str,
    num_speakers: int | None = None,
    with_llm: bool = True,
    hidden: bool = False,
    title: str | None = None,
    participants: list[str] | None = None,
) -> dict:
    from ata.merge import merge
    from ata.naming import identify_speakers, names_only
    from ata.summary import render_summary, summarize

    timings: dict[str, float] = {}
    store_volume.reload()
    defaults = {"hidden": hidden, "created_at": now_iso(), "title": title or job_id, "with_llm": with_llm}
    existing = read_json(job_dir(job_id) / "job.json") or {}
    update_job(job_id, **{key: value for key, value in defaults.items() if key not in existing})
    try:
        update_job(job_id, status="preprocessing")
        started = time.time()
        duration = preprocess.remote(job_id)
        timings["preprocess"] = time.time() - started

        update_job(job_id, status="transcribing", duration=duration)
        started = time.time()
        prompt = f"Participantes da reunião: {', '.join(participants)}." if participants else None
        transcription_call = Transcriber().transcribe.spawn(job_id, prompt)
        diarization_call = Diarizer().diarize.spawn(job_id, num_speakers)
        segments = transcription_call.get()
        timings["transcription_done"] = time.time() - started
        diarization = diarization_call.get()
        timings["asr_and_diarization"] = time.time() - started

        turns = merge(segments, diarization)
        folder = job_dir(job_id)
        write_json(folder / "transcript.json", {"segments": segments, "diarization": diarization, "turns": turns})
        update_job(job_id, status="transcribed", timings=timings)

        if with_llm:
            update_job(job_id, status="identifying_speakers")
            started = time.time()
            identification = identify_speakers(turns, strategy="direct", candidates=participants)
            timings["naming"] = time.time() - started
            write_json(folder / "naming.json", identification)

            update_job(job_id, status="summarizing")
            started = time.time()
            summary = summarize(turns, "speaker_aware", names_only(identification))
            timings["summary"] = time.time() - started
            write_json(folder / "summary.json", {"structured": summary, "text": render_summary(summary)})

        return update_job(job_id, status="done", timings=timings)
    except Exception as error:
        update_job(job_id, status="error", error=repr(error), timings=timings)
        raise


@app.function(image=cpu_image, volumes={STORE_DIR: store_volume}, secrets=secrets, timeout=1800)
def regenerate_summary(job_id: str) -> dict:
    from ata.summary import render_summary, summarize

    store_volume.reload()
    folder = job_dir(job_id)
    turns = read_json(folder / "transcript.json")["turns"]
    names = resolved_names(folder)
    update_job(job_id, status="summarizing")
    summary = summarize(turns, "speaker_aware", names)
    write_json(folder / "summary.json", {"structured": summary, "text": render_summary(summary)})
    return update_job(job_id, status="done")


def resolved_names(folder: Path) -> dict[str, str | None]:
    saved = read_json(folder / "names.json")
    if saved:
        return saved
    return {label: item.get("name") for label, item in (read_json(folder / "naming.json") or {}).items()}


@app.function(image=web_image, volumes={STORE_DIR: store_volume}, secrets=secrets, timeout=600)
@modal.concurrent(max_inputs=20)
@modal.asgi_app(label="app")
def api():
    import secrets as token_secrets
    import shutil

    from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, Response, UploadFile
    from fastapi.responses import FileResponse
    from pydantic import BaseModel

    from ata.auth import AuthError, hash_password, normalize_email, read_session, sign_session, validate_signup, verify_password
    from ata.progress import compute_progress

    web = FastAPI(title="ATA")
    users_dir = Path(STORE_DIR) / "users"
    secret_path = Path(STORE_DIR) / "secret.key"

    class NamesBody(BaseModel):
        names: dict[str, str | None]

    class SignupBody(BaseModel):
        name: str
        email: str
        password: str

    class LoginBody(BaseModel):
        email: str
        password: str

    def session_secret() -> bytes:
        if not secret_path.exists():
            store_volume.reload()
        if not secret_path.exists():
            secret_path.write_bytes(token_secrets.token_bytes(32))
            store_volume.commit()
        return secret_path.read_bytes()

    def email_index() -> dict[str, str]:
        return read_json(users_dir / "emails.json") or {}

    def public_user(user: dict) -> dict:
        return {key: user.get(key) for key in ("id", "name", "email", "is_admin", "created_at")}

    def set_session_cookie(response: Response, user_id: str) -> None:
        response.set_cookie(
            SESSION_COOKIE,
            sign_session(user_id, session_secret()),
            max_age=30 * 24 * 3600,
            httponly=True,
            secure=True,
            samesite="lax",
            path="/",
        )

    def current_user(request: Request) -> dict:
        session = read_session(request.cookies.get(SESSION_COOKIE), session_secret())
        if not session:
            raise HTTPException(status_code=401, detail="not_authenticated")
        user = read_json(users_dir / f"{session.user_id}.json")
        if not user:
            store_volume.reload()
            user = read_json(users_dir / f"{session.user_id}.json")
        if not user:
            raise HTTPException(status_code=401, detail="not_authenticated")
        return user

    def can_see(job: dict, user: dict) -> bool:
        if job.get("hidden"):
            return False
        if user.get("is_admin"):
            return True
        return job.get("owner_id") == user["id"]

    def load_job(job_id: str, user: dict) -> Path:
        store_volume.reload()
        folder = job_dir(job_id)
        job = read_json(folder / "job.json")
        if not job or not can_see(job, user):
            raise HTTPException(status_code=404, detail="meeting not found")
        return folder

    def with_progress(job: dict) -> dict:
        return {**job, "progress": compute_progress(job)}

    def meeting_card(folder: Path, user: dict) -> dict | None:
        job = read_json(folder / "job.json")
        if not job or not can_see(job, user):
            return None
        names = resolved_names(folder)
        card = with_progress(job)
        card.pop("events", None)
        return {**card, "speakers": len(names), "participants": [name for name in names.values() if name]}

    @web.post("/api/auth/signup")
    def signup(body: SignupBody, response: Response) -> dict:
        try:
            validate_signup(body.name, body.email, body.password)
        except AuthError as error:
            raise HTTPException(status_code=400, detail=error.code)
        store_volume.reload()
        email = normalize_email(body.email)
        index = email_index()
        if email in index:
            raise HTTPException(status_code=409, detail="email_taken")
        user = {
            "id": "u" + uuid.uuid4().hex[:15],
            "name": body.name.strip(),
            "email": email,
            "password_hash": hash_password(body.password),
            "is_admin": not index,
            "created_at": now_iso(),
        }
        write_json(users_dir / f"{user['id']}.json", user)
        write_json(users_dir / "emails.json", {**index, email: user["id"]})
        store_volume.commit()
        set_session_cookie(response, user["id"])
        return public_user(user)

    @web.post("/api/auth/login")
    def login(body: LoginBody, response: Response) -> dict:
        store_volume.reload()
        user_id = email_index().get(normalize_email(body.email))
        user = read_json(users_dir / f"{user_id}.json") if user_id else None
        if not user or not verify_password(body.password, user["password_hash"]):
            raise HTTPException(status_code=401, detail="invalid_credentials")
        set_session_cookie(response, user["id"])
        return public_user(user)

    @web.post("/api/auth/logout")
    def logout(response: Response) -> dict:
        response.delete_cookie(SESSION_COOKIE, path="/")
        return {"ok": True}

    @web.get("/api/auth/me")
    def me(user: dict = Depends(current_user)) -> dict:
        return public_user(user)

    @web.post("/api/meetings")
    async def create_meeting(
        file: UploadFile = File(...),
        title: str | None = Form(None),
        num_speakers: int | None = Form(None),
        participants: str | None = Form(None),
        user: dict = Depends(current_user),
    ) -> dict:
        names = [item.strip() for item in (participants or "").replace("\n", ",").split(",") if item.strip()][:60]
        job_id = uuid.uuid4().hex[:12]
        folder = job_dir(job_id)
        folder.mkdir(parents=True, exist_ok=True)
        suffix = Path(file.filename or "audio").suffix or ".bin"
        size = 0
        with open(folder / f"input{suffix}", "wb") as target:
            while chunk := await file.read(8 * 1024 * 1024):
                target.write(chunk)
                size += len(chunk)
        update_job(
            job_id,
            title=(title or "").strip() or Path(file.filename or "Reunião").stem,
            filename=file.filename,
            size=size,
            owner_id=user["id"],
            participants=names,
            with_llm=True,
            status="queued",
            created_at=now_iso(),
        )
        process_meeting.spawn(job_id, num_speakers, True, False, None, names or None)
        return {"id": job_id}

    @web.get("/api/meetings")
    def list_meetings(user: dict = Depends(current_user)) -> list[dict]:
        store_volume.reload()
        root = Path(STORE_DIR) / "jobs"
        cards = [meeting_card(path, user) for path in root.iterdir()] if root.exists() else []
        return sorted((card for card in cards if card), key=lambda card: card.get("created_at", ""), reverse=True)

    @web.get("/api/meetings/{job_id}")
    def get_meeting(job_id: str, user: dict = Depends(current_user)) -> dict:
        from ata.merge import merge

        folder = load_job(job_id, user)
        transcript = read_json(folder / "transcript.json") or {}
        turns = transcript.get("turns", [])
        if turns and "words" not in turns[0] and transcript.get("segments"):
            turns = merge(transcript["segments"], transcript.get("diarization", []))
        return {
            "job": with_progress(read_json(folder / "job.json")),
            "turns": turns,
            "naming": read_json(folder / "naming.json"),
            "names": read_json(folder / "names.json"),
            "summary": read_json(folder / "summary.json"),
        }

    @web.get("/api/meetings/{job_id}/audio")
    def get_audio(job_id: str, user: dict = Depends(current_user)) -> FileResponse:
        folder = load_job(job_id, user)
        audio = folder / "audio.wav"
        if not audio.exists():
            raise HTTPException(status_code=404, detail="audio not ready")
        return FileResponse(audio, media_type="audio/wav")

    @web.put("/api/meetings/{job_id}/names")
    def save_names(job_id: str, body: NamesBody, user: dict = Depends(current_user)) -> dict:
        folder = load_job(job_id, user)
        write_json(folder / "names.json", body.names)
        store_volume.commit()
        return {"ok": True}

    @web.post("/api/meetings/{job_id}/summary")
    def refresh_summary(job_id: str, user: dict = Depends(current_user)) -> dict:
        load_job(job_id, user)
        update_job(job_id, status="summarizing")
        regenerate_summary.spawn(job_id)
        return {"ok": True}

    @web.get("/api/usage")
    def usage(user: dict = Depends(current_user)) -> dict:
        import httpx

        if not user.get("is_admin"):
            raise HTTPException(status_code=403, detail="admin_only")
        result: dict[str, object] = {"checked_at": now_iso()}
        try:
            summary = modal.Workspace.from_context().billing.summary()
            result["modal"] = {
                "metered_cost": float(summary.metered_cost),
                "billed_cost": float(summary.billed_cost),
                "adjustments": {key: float(value) for key, value in summary.adjustments.items()},
                "breakdown": {key: float(value) for key, value in summary.metered_cost_breakdown.items()},
                "monthly_credits": MODAL_MONTHLY_CREDITS,
            }
        except Exception as error:
            result["modal"] = {"error": repr(error)}
        try:
            response = httpx.get(
                "https://openrouter.ai/api/v1/credits",
                headers={"Authorization": f"Bearer {os.environ['OPENROUTER_API_KEY']}"},
                timeout=20,
            )
            response.raise_for_status()
            data = response.json()["data"]
            result["openrouter"] = {
                "total_credits": float(data["total_credits"]),
                "total_usage": float(data["total_usage"]),
            }
        except Exception as error:
            result["openrouter"] = {"error": repr(error)}
        return result

    @web.delete("/api/meetings/{job_id}")
    def delete_meeting(job_id: str, user: dict = Depends(current_user)) -> dict:
        folder = load_job(job_id, user)
        shutil.rmtree(folder)
        store_volume.commit()
        return {"ok": True}

    @web.api_route("/api/{path:path}", methods=["GET", "POST", "PUT", "DELETE"])
    def unknown_api(path: str) -> None:
        raise HTTPException(status_code=404, detail="not_found")

    web_root = Path(WEB_REMOTE_DIR)

    @web.get("/{path:path}")
    def spa(path: str) -> FileResponse:
        if not web_root.exists():
            raise HTTPException(status_code=404, detail="web build not deployed")
        candidate = (web_root / path).resolve()
        if path and candidate.is_file() and web_root.resolve() in candidate.parents:
            return FileResponse(candidate)
        return FileResponse(web_root / "index.html")

    return web


@app.local_entrypoint()
def run(path: str, name: str, num_speakers: int = 0, with_llm: bool = False, group: str = "meetings") -> None:
    source = Path(path).expanduser().resolve()
    job_id = name
    with store_volume.batch_upload(force=True) as batch:
        batch.put_file(str(source), f"/jobs/{job_id}/input{source.suffix}")
    job = process_meeting.remote(job_id, num_speakers or None, with_llm, group != "meetings", source.stem)
    output = Path(__file__).resolve().parent / "runs" / group / name
    output.mkdir(parents=True, exist_ok=True)
    for filename in ["job.json", "transcript.json", "naming.json", "summary.json"]:
        try:
            data = b"".join(store_volume.read_file(f"/jobs/{job_id}/{filename}"))
        except FileNotFoundError:
            continue
        (output / filename).write_bytes(data)
    print(json.dumps(job, ensure_ascii=False, indent=2))
