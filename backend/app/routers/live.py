"""JanDrishti Live endpoints: offices, officers, simulated attendance, Before You Visit, queues, disruptions."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from app.ai.knowledge import serialize_service
from app.core.config import SIMULATED_ATTENDANCE_DISCLAIMER
from app.database.db import db_session, write_audit_log
from app.security.auth import require_role
from app.services.attendance import attendance_provider
from app.services.notifications import create_notification
from app.utils.text import utc_now_iso

router = APIRouter(prefix="/api", tags=["live"])


class DisruptionCreateRequest(BaseModel):
    office_id: int
    service_id: int | None = None
    title: str = Field(..., min_length=4, max_length=160)
    description: str = Field(..., min_length=6, max_length=1000)
    severity: str = Field(default="warning", pattern="^(info|warning|critical)$")


@router.get("/departments")
def list_departments():
    with db_session() as conn:
        rows = conn.execute("SELECT * FROM departments ORDER BY id ASC").fetchall()
    return {"departments": [dict(r) for r in rows], "data_source": "SIMULATED"}


@router.get("/offices")
def list_offices(department_id: int | None = Query(default=None)):
    with db_session() as conn:
        if department_id is not None:
            rows = conn.execute(
                """
                SELECT o.*, d.name AS department_name, d.code AS department_code
                FROM offices o
                JOIN departments d ON d.id = o.department_id
                WHERE o.department_id = ?
                ORDER BY o.id ASC
                """,
                (department_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT o.*, d.name AS department_name, d.code AS department_code
                FROM offices o
                JOIN departments d ON d.id = o.department_id
                ORDER BY o.id ASC
                """
            ).fetchall()
        offices = []
        for row in rows:
            item = dict(row)
            oid = row["id"]
            item["officer_count"] = conn.execute(
                "SELECT COUNT(*) AS cnt FROM officers WHERE office_id = ?", (oid,)
            ).fetchone()["cnt"]
            item["active_disruptions"] = conn.execute(
                "SELECT COUNT(*) AS cnt FROM service_disruptions WHERE office_id = ? AND status = 'active'",
                (oid,),
            ).fetchone()["cnt"]
            offices.append(item)
    return {
        "disclaimer": SIMULATED_ATTENDANCE_DISCLAIMER,
        "offices": offices,
    }


@router.get("/offices/{office_id}")
def get_office_detail(office_id: int):
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT o.*, d.name AS department_name, d.code AS department_code
            FROM offices o
            JOIN departments d ON d.id = o.department_id
            WHERE o.id = ?
            """,
            (office_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Office not found.")
        officers = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM officers WHERE office_id = ? ORDER BY id ASC", (office_id,)
            ).fetchall()
        ]
        hours = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM office_working_hours WHERE office_id = ? ORDER BY id ASC", (office_id,)
            ).fetchall()
        ]
        queues = [
            dict(r)
            for r in conn.execute(
                """
                SELECT sa.*, s.name AS service_name, s.code AS service_code
                FROM service_availability sa
                JOIN services s ON s.id = sa.service_id
                WHERE sa.office_id = ?
                ORDER BY s.name ASC
                """,
                (office_id,),
            ).fetchall()
        ]
        disruptions = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM service_disruptions WHERE office_id = ? ORDER BY created_at DESC",
                (office_id,),
            ).fetchall()
        ]
    return {
        "disclaimer": SIMULATED_ATTENDANCE_DISCLAIMER,
        "office": dict(row),
        "officers": officers,
        "working_hours": hours,
        "service_availability": queues,
        "disruptions": disruptions,
    }


@router.get("/services")
def list_services(department_id: int | None = Query(default=None)):
    with db_session() as conn:
        if department_id is not None:
            rows = conn.execute(
                """
                SELECT s.*, d.name AS department_name, o.name AS office_name
                FROM services s
                JOIN departments d ON d.id = s.department_id
                LEFT JOIN offices o ON o.id = s.office_id
                WHERE s.department_id = ?
                ORDER BY s.id ASC
                """,
                (department_id,),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT s.*, d.name AS department_name, o.name AS office_name
                FROM services s
                JOIN departments d ON d.id = s.department_id
                LEFT JOIN offices o ON o.id = s.office_id
                ORDER BY s.id ASC
                """
            ).fetchall()
    return {
        "services": [serialize_service(r) for r in rows],
        "disclaimer": "General guidance only — verify official fees, eligibility, and deadlines.",
    }


@router.get("/officers")
def list_officers(office_id: int | None = Query(default=None)):
    return attendance_provider.get_office_attendance(office_id=office_id)


@router.get("/attendance")
def get_attendance(office_id: int | None = Query(default=None)):
    return attendance_provider.get_office_attendance(office_id=office_id)


@router.get("/queues")
def list_queues(office_id: int | None = Query(default=None)):
    with db_session() as conn:
        base_sql = """
            SELECT sa.*, o.name AS office_name, s.name AS service_name, s.code AS service_code
            FROM service_availability sa
            JOIN offices o ON o.id = sa.office_id
            JOIN services s ON s.id = sa.service_id
        """
        if office_id is not None:
            rows = conn.execute(base_sql + " WHERE sa.office_id = ? ORDER BY o.id, s.id", (office_id,)).fetchall()
        else:
            rows = conn.execute(base_sql + " ORDER BY o.id, s.id").fetchall()
    return {
        "data_source": "SIMULATED",
        "disclaimer": "SIMULATED QUEUE TELEMETRY — NOT LIVE OFFICE MEASUREMENTS.",
        "queues": [dict(r) for r in rows],
    }


@router.get("/before-you-visit")
def before_you_visit(
    office_id: int = Query(...),
    service_id: int = Query(...),
):
    with db_session() as conn:
        office = conn.execute(
            """
            SELECT o.*, d.name AS department_name
            FROM offices o
            JOIN departments d ON d.id = o.department_id
            WHERE o.id = ?
            """,
            (office_id,),
        ).fetchone()
        service = conn.execute(
            """
            SELECT s.*, d.name AS department_name, o.name AS office_name
            FROM services s
            JOIN departments d ON d.id = s.department_id
            LEFT JOIN offices o ON o.id = s.office_id
            WHERE s.id = ?
            """,
            (service_id,),
        ).fetchone()
        if not office or not service:
            raise HTTPException(status_code=404, detail="Selected office or service was not found.")

        avail = conn.execute(
            "SELECT * FROM service_availability WHERE office_id = ? AND service_id = ?",
            (office_id, service_id),
        ).fetchone()
        officers = [
            dict(r)
            for r in conn.execute(
                "SELECT id, full_name, designation, counter_label, attendance_status, service_status, availability_note, last_updated FROM officers WHERE office_id = ?",
                (office_id,),
            ).fetchall()
        ]
        disruptions = [
            dict(r)
            for r in conn.execute(
                """
                SELECT id, title, description, severity, created_at
                FROM service_disruptions
                WHERE office_id = ? AND status = 'active'
                  AND (service_id IS NULL OR service_id = ?)
                """,
                (office_id, service_id),
            ).fetchall()
        ]

    svc_data = serialize_service(service)
    avail_dict = dict(avail) if avail else None
    present_officers = sum(1 for o in officers if o["attendance_status"] == "present")

    if disruptions:
        recommendation = (
            "Consider confirming locally before visiting: active disruption alert recorded for this office/service."
        )
        confidence = "low (simulated demo status)"
    elif avail_dict and avail_dict["status"] == "available" and present_officers > 0:
        recommendation = (
            "Appears suitable for a visit based on simulated demo data — bring all listed documents and confirm official holiday hours."
        )
        confidence = "moderate (simulated demo data — not guaranteed live)"
    elif not avail_dict or avail_dict["status"] == "unknown":
        recommendation = (
            "Live status is unavailable for this office/service. Carry required documents and verify operating hours officially before travelling."
        )
        confidence = "unknown"
    else:
        recommendation = (
            "Possible delay or limited counter availability (simulated). Consider online portal alternatives first."
        )
        confidence = "low (simulated demo data)"

    return {
        "office": dict(office),
        "service": svc_data,
        "availability": avail_dict,
        "officers": officers,
        "active_disruptions": disruptions,
        "recommendation": recommendation,
        "confidence": confidence,
        "disclaimer": SIMULATED_ATTENDANCE_DISCLAIMER,
        "generated_at": utc_now_iso(),
    }


@router.get("/disruptions")
def list_disruptions(active_only: bool = Query(default=False)):
    with db_session() as conn:
        sql = """
            SELECT sd.*, o.name AS office_name, s.name AS service_name
            FROM service_disruptions sd
            JOIN offices o ON o.id = sd.office_id
            LEFT JOIN services s ON s.id = sd.service_id
        """
        if active_only:
            sql += " WHERE sd.status = 'active'"
        sql += " ORDER BY sd.created_at DESC"
        rows = conn.execute(sql).fetchall()
    return {"disruptions": [dict(r) for r in rows]}


@router.post("/disruptions", status_code=status.HTTP_201_CREATED)
def create_disruption(
    payload: DisruptionCreateRequest,
    user: dict = Depends(require_role("admin")),
):
    now = utc_now_iso()
    with db_session() as conn:
        office = conn.execute("SELECT id, name FROM offices WHERE id = ?", (payload.office_id,)).fetchone()
        if not office:
            raise HTTPException(status_code=404, detail="Office not found.")
        cur = conn.execute(
            """
            INSERT INTO service_disruptions (
                office_id, service_id, title, description, severity, status,
                data_source, created_by_user_id, created_at
            ) VALUES (?, ?, ?, ?, ?, 'active', 'ADMIN_REPORTED', ?, ?)
            """,
            (
                payload.office_id,
                payload.service_id,
                payload.title.strip(),
                payload.description.strip(),
                payload.severity,
                user["id"],
                now,
            ),
        )
        did = cur.lastrowid
        create_notification(
            conn,
            target_role="citizen",
            title=f"Service Alert: {payload.title.strip()}",
            message=f"{office['name']}: {payload.description.strip()}",
            category="disruption",
        )
        write_audit_log(conn, user["id"], user["role"], "disruption_created", "disruption", str(did))
        row = conn.execute("SELECT * FROM service_disruptions WHERE id = ?", (did,)).fetchone()
    return {"disruption": dict(row)}


@router.post("/disruptions/{disruption_id}/resolve")
def resolve_disruption(
    disruption_id: int,
    user: dict = Depends(require_role("admin")),
):
    now = utc_now_iso()
    with db_session() as conn:
        row = conn.execute("SELECT id FROM service_disruptions WHERE id = ?", (disruption_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Disruption alert not found.")
        conn.execute(
            "UPDATE service_disruptions SET status = 'resolved', resolved_at = ? WHERE id = ?",
            (now, disruption_id),
        )
        write_audit_log(conn, user["id"], user["role"], "disruption_resolved", "disruption", str(disruption_id))
    return {"status": "resolved", "id": disruption_id}
