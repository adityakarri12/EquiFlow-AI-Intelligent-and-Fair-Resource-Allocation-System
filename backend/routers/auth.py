import hashlib
import json
import os
import secrets
import hmac
from datetime import datetime, timedelta
from typing import Dict, Any, Optional

from fastapi import APIRouter, HTTPException, Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import jwt, JWTError
from pydantic import BaseModel

router = APIRouter()
security = HTTPBearer(auto_error=False)

SECRET_KEY = os.getenv("EQUIFLOW_SECRET_KEY", "dev_only_change_me")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("EQUIFLOW_TOKEN_EXPIRE_MINUTES", "30"))
PBKDF2_ITERATIONS = int(os.getenv("EQUIFLOW_PBKDF2_ITERATIONS", "240000"))
MAX_LOGIN_ATTEMPTS = int(os.getenv("EQUIFLOW_MAX_LOGIN_ATTEMPTS", "5"))
LOCKOUT_MINUTES = int(os.getenv("EQUIFLOW_LOCKOUT_MINUTES", "5"))

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
DATA_DIR = os.path.join(BASE_DIR, "backend", "data")
USERS_FILE = os.path.join(DATA_DIR, "users.json")
_LOGIN_ATTEMPTS: Dict[str, Dict[str, Any]] = {}


class UserLogin(BaseModel):
    username: str
    password: str


class UserSignup(BaseModel):
    username: str
    password: str
    role: str = "User"


class Token(BaseModel):
    access_token: str
    token_type: str
    role: str


class SignupResponse(BaseModel):
    message: str
    username: str
    role: str


def _hash_password(raw_password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        raw_password.encode("utf-8"),
        salt.encode("utf-8"),
        PBKDF2_ITERATIONS,
    ).hex()
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt}${digest}"


def _verify_password(raw_password: str, stored_hash: str) -> bool:
    if not stored_hash:
        return False

    # Backward compatibility for legacy sha256-hashed users.
    if "$" not in stored_hash:
        legacy = hashlib.sha256(raw_password.encode("utf-8")).hexdigest()
        return hmac.compare_digest(legacy, stored_hash)

    try:
        scheme, iter_text, salt, digest = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_text)
    except ValueError:
        return False

    computed = hashlib.pbkdf2_hmac(
        "sha256",
        raw_password.encode("utf-8"),
        salt.encode("utf-8"),
        iterations,
    ).hex()
    return hmac.compare_digest(computed, digest)


def _check_lockout(username: str) -> Optional[str]:
    entry = _LOGIN_ATTEMPTS.get(username)
    if not entry:
        return None

    lockout_until = entry.get("lockout_until")
    if lockout_until and datetime.utcnow() < lockout_until:
        seconds_left = int((lockout_until - datetime.utcnow()).total_seconds())
        return f"Too many login attempts. Try again in {max(1, seconds_left)}s"
    return None


def _record_failed_attempt(username: str) -> None:
    now = datetime.utcnow()
    entry = _LOGIN_ATTEMPTS.get(username, {"count": 0, "first_failed_at": now, "lockout_until": None})

    first_failed_at = entry.get("first_failed_at", now)
    if (now - first_failed_at) > timedelta(minutes=LOCKOUT_MINUTES):
        entry = {"count": 0, "first_failed_at": now, "lockout_until": None}

    entry["count"] = int(entry.get("count", 0)) + 1
    if entry["count"] >= MAX_LOGIN_ATTEMPTS:
        entry["lockout_until"] = now + timedelta(minutes=LOCKOUT_MINUTES)
    _LOGIN_ATTEMPTS[username] = entry


def _reset_failed_attempts(username: str) -> None:
    _LOGIN_ATTEMPTS.pop(username, None)


def _ensure_users_file() -> None:
    os.makedirs(DATA_DIR, exist_ok=True)
    if not os.path.exists(USERS_FILE):
        default_users = {
            "admin": {
                "username": "admin",
                "password_hash": _hash_password("admin_demo123"),
                "role": "Admin",
            },
            "user": {
                "username": "user",
                "password_hash": _hash_password("user_demo123"),
                "role": "User",
            },
        }
        with open(USERS_FILE, "w", encoding="utf-8") as f:
            json.dump(default_users, f, indent=2)


def _load_users() -> Dict[str, Dict[str, str]]:
    _ensure_users_file()
    with open(USERS_FILE, "r", encoding="utf-8") as f:
        data = json.load(f)
    return data if isinstance(data, dict) else {}


def _save_users(users: Dict[str, Dict[str, str]]) -> None:
    _ensure_users_file()
    with open(USERS_FILE, "w", encoding="utf-8") as f:
        json.dump(users, f, indent=2)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    expire = datetime.utcnow() + (expires_delta or timedelta(minutes=15))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> Dict[str, Any]:
    if not credentials:
        raise HTTPException(status_code=401, detail="Authentication required")

    token = credentials.credentials
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    username = payload.get("sub")
    role = payload.get("role")
    if not username or not role:
        raise HTTPException(status_code=401, detail="Invalid token payload")

    users = _load_users()
    db_user = users.get(username)
    if not db_user:
        raise HTTPException(status_code=401, detail="User not found for token")

    return {"username": username, "role": role}


def require_roles(allowed_roles: set[str]):
    def _role_guard(user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
        if user.get("role") not in allowed_roles:
            raise HTTPException(status_code=403, detail="Insufficient permissions")
        return user

    return _role_guard


@router.post("/login", response_model=Token)
def login(user: UserLogin):
    username = user.username.strip()

    lockout_message = _check_lockout(username)
    if lockout_message:
        raise HTTPException(status_code=429, detail=lockout_message)

    users = _load_users()

    db_user = users.get(username)
    if not db_user:
        _record_failed_attempt(username)
        raise HTTPException(status_code=404, detail="User does not exist")

    if not _verify_password(user.password, db_user.get("password_hash", "")):
        _record_failed_attempt(username)
        raise HTTPException(status_code=401, detail="Wrong credentials")

    _reset_failed_attempts(username)

    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": username, "role": db_user.get("role", "User")},
        expires_delta=access_token_expires,
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "role": db_user.get("role", "User"),
    }


@router.post("/signup", response_model=SignupResponse)
def signup(user: UserSignup):
    username = user.username.strip()
    password = user.password.strip()

    if len(username) < 3:
        raise HTTPException(status_code=400, detail="Username must be at least 3 characters")
    if len(password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")

    users = _load_users()
    if username in users:
        raise HTTPException(status_code=409, detail="User already exists")

    role = "Admin" if user.role == "Admin" else "User"
    users[username] = {
        "username": username,
        "password_hash": _hash_password(password),
        "role": role,
    }
    _save_users(users)

    return {
        "message": "Signup successful. You can now log in.",
        "username": username,
        "role": role,
    }


@router.get("/me")
def me(user: Dict[str, Any] = Depends(get_current_user)):
    return user
