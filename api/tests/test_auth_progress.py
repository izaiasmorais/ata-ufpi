from datetime import datetime, timedelta, timezone

import pytest

from ata.auth import AuthError, hash_password, read_session, sign_session, validate_signup, verify_password
from ata.progress import compute_progress

SECRET = b"test-secret"


def test_password_roundtrip() -> None:
    stored = hash_password("correct horse")
    assert verify_password("correct horse", stored)
    assert not verify_password("wrong horse", stored)
    assert not verify_password("anything", "plain-text")


def test_session_roundtrip_and_tampering() -> None:
    token = sign_session("u123", SECRET, now=1000)
    session = read_session(token, SECRET, now=1001)
    assert session is not None and session.user_id == "u123"
    assert read_session(token.replace("u123", "u999"), SECRET, now=1001) is None
    assert read_session(token, b"other-secret", now=1001) is None
    assert read_session(token, SECRET, now=1000 + 31 * 24 * 3600) is None
    assert read_session(None, SECRET) is None


def test_signup_validation() -> None:
    validate_signup("Ana", "ana@example.com", "12345678")
    for name, email, password, code in [
        ("", "ana@example.com", "12345678", "name_required"),
        ("Ana", "not-an-email", "12345678", "invalid_email"),
        ("Ana", "ana@example.com", "short", "weak_password"),
    ]:
        with pytest.raises(AuthError) as error:
            validate_signup(name, email, password)
        assert error.value.code == code


def at(base: datetime, seconds: int) -> str:
    return (base + timedelta(seconds=seconds)).isoformat()


def test_progress_while_transcribing() -> None:
    base = datetime(2026, 11, 29, 12, tzinfo=timezone.utc)
    job = {
        "status": "transcribing",
        "duration": 1800,
        "created_at": at(base, 0),
        "events": [
            {"status": "queued", "at": at(base, 0)},
            {"status": "preprocessing", "at": at(base, 2)},
            {"status": "transcribing", "at": at(base, 12)},
        ],
    }
    progress = compute_progress(job, now=base + timedelta(seconds=72))
    assert progress["stage"] == "transcribing"
    assert 0 < progress["percent"] < 100
    assert progress["stage_elapsed_seconds"] == 60
    assert [step["state"] for step in progress["steps"]] == ["done", "done", "active", "pending", "pending"]
    assert progress["steps"][1]["seconds"] == 10
    assert progress["eta_seconds"] > 0


def test_progress_done_and_transcription_only() -> None:
    base = datetime(2026, 11, 29, 12, tzinfo=timezone.utc)
    job = {"status": "done", "with_llm": False, "duration": 600, "created_at": at(base, 0), "events": []}
    progress = compute_progress(job, now=base)
    assert progress["percent"] == 100.0
    assert progress["eta_seconds"] == 0
    assert len(progress["steps"]) == 3
    assert all(step["state"] == "done" for step in progress["steps"])


def test_progress_error_marks_current_step() -> None:
    job = {"status": "error", "events": [{"status": "error", "at": "2026-11-29T12:00:00+00:00"}]}
    progress = compute_progress(job)
    assert progress["eta_seconds"] == 0
