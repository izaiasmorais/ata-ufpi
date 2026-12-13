import hashlib
import hmac
import re
import secrets
import time
from dataclasses import dataclass

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
MIN_PASSWORD_LENGTH = 8
SESSION_SECONDS = 30 * 24 * 3600
SCRYPT_N = 2**14
SCRYPT_R = 8
SCRYPT_P = 1


class AuthError(ValueError):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


@dataclass
class Session:
    user_id: str
    expires_at: int


def normalize_email(email: str) -> str:
    return email.strip().lower()


def validate_signup(name: str, email: str, password: str) -> None:
    if not name.strip():
        raise AuthError("name_required")
    if not EMAIL_PATTERN.match(normalize_email(email)):
        raise AuthError("invalid_email")
    if len(password) < MIN_PASSWORD_LENGTH:
        raise AuthError("weak_password")


def hash_password(password: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=32)
    return f"scrypt${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, salt_hex, digest_hex = stored.split("$")
    except ValueError:
        return False
    if scheme != "scrypt":
        return False
    candidate = hash_password(password, bytes.fromhex(salt_hex)).split("$")[2]
    return hmac.compare_digest(candidate, digest_hex)


def sign_session(user_id: str, secret: bytes, now: float | None = None) -> str:
    expires_at = int((now or time.time()) + SESSION_SECONDS)
    payload = f"{user_id}.{expires_at}"
    signature = hmac.new(secret, payload.encode(), hashlib.sha256).hexdigest()
    return f"{payload}.{signature}"


def read_session(token: str | None, secret: bytes, now: float | None = None) -> Session | None:
    if not token:
        return None
    parts = token.split(".")
    if len(parts) != 3:
        return None
    user_id, expires_text, signature = parts
    expected = hmac.new(secret, f"{user_id}.{expires_text}".encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(signature, expected) or not expires_text.isdigit():
        return None
    if int(expires_text) < (now or time.time()):
        return None
    return Session(user_id=user_id, expires_at=int(expires_text))
