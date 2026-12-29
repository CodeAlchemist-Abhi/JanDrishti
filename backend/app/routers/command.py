"""JanDrishti Command Centre endpoints (strictly admin-only RBAC)."""

import json

from fastapi import APIRouter, Depends, Query

from app.core.config import SIMULATED_ATTENDANCE_DISCLAIMER
from app.database.db import db_session
from app.security.auth import require_role
from app.services.analytics import compute_predictive_insights, compute_trust_scorecards

router = APIRouter(prefix="/api/command", tags=["command"])


@router.get("/overview")
def command_overview(user: dict = Depends(require_role("admin"))):
    with db_session() as conn:
        counts = {
            "departments": conn.execute("SELECT COUNT(*) AS c FROM departments").fetchone()["c"],
            "offices": conn.execute("SELECT COUNT(*) AS c FROM offices").fetchone()["c"],
            "officers": conn.execute("SELECT COUNT(*) AS c FROM officers").fetchone()["c"],
            "services": conn.execute("SELECT COUNT(*) AS c FROM services").fetchone()["c"],
            "total_cases": conn.execute("SELECT COUNT(*) AS c FROM complaints").fetchone()["c"],
            "awaiting_verification": conn.execute(
                "SELECT COUNT(*) AS c FROM complaints WHERE verification_outcome = 'unverified'"
            ).fetchone()["c"],
            "officer_response_pending_review": conn.execute(
                "SELECT COUNT(*) AS c FROM complaints WHERE status = 'Officer Response Received'"
            ).fetchone()["c"],
            "verified_issues": conn.execute(
                "SELECT COUNT(*) AS c FROM complaints WHERE is_verified_for_score = 1"
            ).fetchone()["c"],
            "active_disruptions": conn.execute(
                "SELECT COUNT(*) AS c FROM service_disruptions WHERE status = 'active'"
            ).fetchone()["c"],
            "feedback_items": conn.execute("SELECT COUNT(*) AS c FROM citizen_feedback").fetchone()["c"],
        }
        workload = [
            dict(r)
            for r in conn.execute(
                """
                SELECT o.id AS office_id, o.name AS office_name,
                       COUNT(c.id) AS open_cases
                FROM offices o
                LEFT JOIN complaints c
                  ON c.office_id = o.id
                 AND c.status NOT IN ('Resolved', 'Closed', 'Rejected with Explanation')
                GROUP BY o.id
                ORDER BY open_cases DESC
                """
            ).fetchall()
        ]
    return {
        "disclaimer": SIMULATED_ATTENDANCE_DISCLAIMER,
        "viewer": {"id": user["id"], "full_name": user["full_name"], "role": user["role"]},
        "counts": counts,
        "workload_distribution": workload,
        "scorecards": compute_trust_scorecards(),
        "predictive": compute_predictive_insights(),
    }


@router.get("/audit-logs")
def get_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    _user: dict = Depends(require_role("admin")),
):
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
    return {
        "logs": [
            {
                "id": r["id"],
                "actor_user_id": r["actor_user_id"],
                "actor_role": r["actor_role"],
                "action": r["action"],
                "resource_type": r["resource_type"],
                "resource_id": r["resource_id"],
                "details": json.loads(r["details_json"] or "{}"),
                "created_at": r["created_at"],
            }
            for r in rows
        ]
    }


@router.get("/users")
def list_users(_user: dict = Depends(require_role("admin"))):
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT id, email, full_name, role, office_id, is_demo, preferred_language, created_at
            FROM users ORDER BY id ASC
            """
        ).fetchall()
    return {"users": [dict(r) for r in rows]}
