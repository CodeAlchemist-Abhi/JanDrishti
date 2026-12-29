"""JanDrishti Connect endpoints: map, citizen voice, surveys, notifications, offline bundle, privacy centre."""

import json

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field

from app.database.db import db_session, write_audit_log
from app.security.auth import get_current_user, get_optional_user
from app.security.ratelimit import enforce_rate_limit
from app.services.notifications import external_channel_status
from app.utils.text import utc_now_iso

router = APIRouter(prefix="/api/connect", tags=["connect"])


class FeedbackCreateRequest(BaseModel):
    office_id: int | None = None
    service_id: int | None = None
    rating: int = Field(..., ge=1, le=5)
    category: str = Field(default="service_experience", max_length=60)
    comment: str = Field(..., min_length=5, max_length=1200)


class SurveyRespondRequest(BaseModel):
    selected_option: str = Field(..., min_length=1, max_length=200)
    comment: str | None = Field(default=None, max_length=600)


class PrivacyUpdateRequest(BaseModel):
    preferred_language: str = Field(default="en", pattern="^(en|te|hi)$")
    privacy_minimize_logs: bool = True


@router.get("/map")
def get_civic_map():
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT o.*, d.name AS department_name,
                   (SELECT COUNT(*) FROM officers off WHERE off.office_id = o.id) AS officer_count,
                   (SELECT COUNT(*) FROM service_disruptions sd WHERE sd.office_id = o.id AND sd.status = 'active') AS active_disruptions,
                   (SELECT COUNT(*) FROM complaints c WHERE c.office_id = o.id AND c.is_verified_for_score = 1) AS verified_issues,
                   (SELECT COUNT(*) FROM complaints c WHERE c.office_id = o.id AND c.verification_outcome = 'unverified') AS unverified_reports
            FROM offices o
            JOIN departments d ON d.id = o.department_id
            ORDER BY o.id ASC
            """
        ).fetchall()
    return {
        "disclaimer": (
            "Office coordinates marked 'SIMULATED' are demonstration points — NOT verified government GIS locations. "
            "Offices without coordinates are listed separately rather than pinned."
        ),
        "pinned_offices": [dict(r) for r in rows if r["latitude"] is not None and r["longitude"] is not None],
        "unpinned_offices": [dict(r) for r in rows if r["latitude"] is None or r["longitude"] is None],
    }


@router.get("/feedback")
def list_feedback():
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT f.id, f.office_id, o.name AS office_name, f.service_id, s.name AS service_name,
                   f.rating, f.category, f.comment, f.confirmed_resolved, f.created_at
            FROM citizen_feedback f
            LEFT JOIN offices o ON o.id = f.office_id
            LEFT JOIN services s ON s.id = f.service_id
            WHERE f.moderation_status = 'visible'
            ORDER BY f.created_at DESC
            LIMIT 50
            """
        ).fetchall()
    return {"feedback": [dict(r) for r in rows]}


@router.post("/feedback", status_code=status.HTTP_201_CREATED)
def submit_feedback(
    payload: FeedbackCreateRequest,
    request: Request,
    user: dict | None = Depends(get_optional_user),
):
    enforce_rate_limit(request, scope="feedback_submit", max_requests=15, window_seconds=60)
    now = utc_now_iso()
    with db_session() as conn:
        cur = conn.execute(
            """
            INSERT INTO citizen_feedback (
                user_id, office_id, service_id, rating, category, comment, moderation_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'visible', ?)
            """,
            (
                user["id"] if user else None,
                payload.office_id,
                payload.service_id,
                payload.rating,
                payload.category.strip(),
                payload.comment.strip(),
                now,
            ),
        )
        fid = cur.lastrowid
    return {"id": fid, "status": "submitted"}


@router.get("/surveys")
def list_surveys():
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM surveys WHERE is_active = 1 ORDER BY id DESC").fetchall()
        surveys = []
        for s in rows:
            options = json.loads(s["options_json"] or "[]")
            tally = {opt: 0 for opt in options}
            resps = conn.execute(
                "SELECT selected_option, COUNT(*) AS cnt FROM survey_responses WHERE survey_id = ? GROUP BY selected_option",
                (s["id"],),
            ).fetchall()
            for r in resps:
                if r["selected_option"] in tally:
                    tally[r["selected_option"]] = r["cnt"]
            surveys.append({
                "id": s["id"],
                "title": s["title"],
                "description": s["description"],
                "options": options,
                "tally": tally,
                "total_responses": sum(tally.values()),
            })
    return {"surveys": surveys}


@router.post("/surveys/{survey_id}/respond", status_code=status.HTTP_201_CREATED)
def respond_survey(
    survey_id: int,
    payload: SurveyRespondRequest,
    request: Request,
    user: dict | None = Depends(get_optional_user),
):
    enforce_rate_limit(request, scope="survey_respond", max_requests=20, window_seconds=60)
    with db_session() as conn:
        s = conn.execute("SELECT * FROM surveys WHERE id = ? AND is_active = 1", (survey_id,)).fetchone()
        if not s:
            raise HTTPException(status_code=404, detail="Survey not found.")
        options = json.loads(s["options_json"] or "[]")
        if payload.selected_option not in options:
            raise HTTPException(status_code=400, detail="Invalid survey option.")
        conn.execute(
            "INSERT INTO survey_responses (survey_id, user_id, selected_option, comment, created_at) VALUES (?, ?, ?, ?, ?)",
            (survey_id, user["id"] if user else None, payload.selected_option, (payload.comment or "").strip() or None, utc_now_iso()),
        )
    return {"status": "recorded"}


@router.get("/notifications")
def list_notifications(user: dict | None = Depends(get_optional_user)):
    with db_session() as conn:
        if user:
            rows = conn.execute(
                """
                SELECT * FROM notifications
                WHERE user_id = ? OR target_role = ? OR (user_id IS NULL AND target_role IS NULL)
                ORDER BY created_at DESC LIMIT 30
                """,
                (user["id"], user["role"]),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT * FROM notifications
                WHERE user_id IS NULL AND (target_role = 'citizen' OR target_role IS NULL)
                ORDER BY created_at DESC LIMIT 20
                """
            ).fetchall()
    return {
        "notifications": [dict(r) for r in rows],
        "channels": external_channel_status(),
    }


@router.post("/notifications/{notification_id}/read")
def mark_notification_read(notification_id: int, user: dict = Depends(get_current_user)):
    with db_session() as conn:
        row = conn.execute("SELECT * FROM notifications WHERE id = ?", (notification_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Notification not found.")
        if row["user_id"] not in (None, user["id"]) and user["role"] != "admin":
            raise HTTPException(status_code=403, detail="Not authorized.")
        conn.execute("UPDATE notifications SET is_read = 1 WHERE id = ?", (notification_id,))
    return {"id": notification_id, "is_read": True}


@router.get("/offline-bundle")
def get_offline_bundle():
    """Return cacheable static/general guidance ONLY (never live attendance/queues)."""
    with db_session() as conn:
        services = [
            {
                "id": r["id"],
                "code": r["code"],
                "name": r["name"],
                "category": r["category"],
                "description": r["description"],
                "required_documents": json.loads(r["required_documents_json"] or "[]"),
                "steps": json.loads(r["steps_json"] or "[]"),
                "official_portal_note": r["official_portal_note"],
            }
            for r in conn.execute("SELECT * FROM services ORDER BY id ASC").fetchall()
        ]
        offices = [
            {
                "id": r["id"],
                "name": r["name"],
                "address": r["address"],
                "working_hours": r["working_hours"],
                "data_source": r["data_source"],
            }
            for r in conn.execute("SELECT * FROM offices ORDER BY id ASC").fetchall()
        ]
    return {
        "cached_at": utc_now_iso(),
        "services": services,
        "offices_directory": offices,
        "note": "Offline Lite caches general guidance and office directory only. Live attendance and queue data are intentionally excluded.",
    }


@router.get("/privacy/me")
def get_privacy_summary(user: dict = Depends(get_current_user)):
    with db_session() as conn:
        cases_cnt = conn.execute(
            "SELECT COUNT(*) AS cnt FROM complaints WHERE citizen_user_id = ?", (user["id"],)
        ).fetchone()["cnt"]
        files_cnt = conn.execute(
            "SELECT COUNT(*) AS cnt FROM evidence_files WHERE uploaded_by_user_id = ?", (user["id"],)
        ).fetchone()["cnt"]
    return {
        "user": user,
        "data_held": {
            "submitted_cases": cases_cnt,
            "private_uploaded_files": files_cnt,
        },
        "retention_policy_days": 90,
        "principles": [
            "Uploaded evidence and documents are stored privately outside public web paths.",
            "Analytics aggregate counts only — citizen identities are never exposed.",
            "Voice audio is processed in memory and not persisted to disk.",
        ],
    }


@router.patch("/privacy/me")
def update_privacy_settings(
    payload: PrivacyUpdateRequest,
    user: dict = Depends(get_current_user),
):
    with db_session() as conn:
        conn.execute(
            "UPDATE users SET preferred_language = ?, privacy_minimize_logs = ? WHERE id = ?",
            (payload.preferred_language, 1 if payload.privacy_minimize_logs else 0, user["id"]),
        )
        write_audit_log(conn, user["id"], user["role"], "privacy_settings_updated", "user", str(user["id"]))
    return {"status": "updated", "preferred_language": payload.preferred_language, "privacy_minimize_logs": payload.privacy_minimize_logs}
