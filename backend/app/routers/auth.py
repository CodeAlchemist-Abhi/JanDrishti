"""Authentication and role-based demo account endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.database.db import db_session, write_audit_log
from app.database.seed import DEMO_ACCOUNTS
from app.security.auth import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.security.ratelimit import enforce_rate_limit
from app.utils.text import utc_now_iso

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=160)
    password: str = Field(..., min_length=1, max_length=200)


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=8, max_length=200)
    preferred_language: str = Field(default="en", pattern="^(en|te|hi)$")


@router.get("/demo-accounts")
def list_demo_accounts():
    """Return clearly labelled demonstration accounts for hackathon judges."""
    return {
        "disclaimer": (
            "DEMONSTRATION ACCOUNTS ONLY — For local hackathon evaluation. "
            "Do not use real credentials."
        ),
        "accounts": [
            {
                "email": a["email"],
                "full_name": a["full_name"],
                "role": a["role"],
                "password": a["password"],
                "description": a["description"],
            }
            for a in DEMO_ACCOUNTS
        ],
    }


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register_citizen(payload: RegisterRequest, request: Request):
    enforce_rate_limit(request, scope="auth_register", max_requests=10, window_seconds=60)
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    now = utc_now_iso()
    with db_session() as conn:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        cur = conn.execute(
            """
            INSERT INTO users (
                email, full_name, role, office_id, password_hash,
                is_demo, preferred_language, privacy_minimize_logs, created_at
            ) VALUES (?, ?, 'citizen', NULL, ?, 0, ?, 1, ?)
            """,
            (email, payload.full_name.strip(), hash_password(payload.password), payload.preferred_language, now),
        )
        uid = cur.lastrowid
        write_audit_log(conn, uid, "citizen", "user_registered", "user", str(uid))
        user = dict(
            conn.execute(
                """
                SELECT id, email, full_name, role, office_id, is_demo,
                       preferred_language, privacy_minimize_logs, created_at
                FROM users WHERE id = ?
                """,
                (uid,),
            ).fetchone()
        )
    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.post("/login")
def login(payload: LoginRequest, request: Request):
    enforce_rate_limit(request, scope="auth_login", max_requests=20, window_seconds=60)
    email = payload.email.strip().lower()
    with db_session() as conn:
        row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
        if not row or not verify_password(payload.password, row["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid email or password.")
        user = {
            "id": row["id"],
            "email": row["email"],
            "full_name": row["full_name"],
            "role": row["role"],
            "office_id": row["office_id"],
            "is_demo": bool(row["is_demo"]),
            "preferred_language": row["preferred_language"],
            "privacy_minimize_logs": bool(row["privacy_minimize_logs"]),
            "created_at": row["created_at"],
        }
        write_audit_log(conn, row["id"], row["role"], "user_login", "user", str(row["id"]))
    token = create_access_token(user)
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.get("/me")
def get_me(user: dict = Depends(get_current_user)):
    return {"user": user}
