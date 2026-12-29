"""JanDrishti Trust endpoints: GeoProof reporting, RBAC evidence, officer responses, fair verification, hash-chain audit."""

import json
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from app.core.config import DEFAULT_EVIDENCE_RETENTION_DAYS
from app.database.db import (
    append_complaint_event,
    db_session,
    verify_complaint_chain,
    write_audit_log,
)
from app.security.auth import get_current_user, get_optional_user, require_role
from app.security.files import (
    ALLOWED_EVIDENCE_TYPES,
    resolve_private_file,
    store_private_file,
    validate_and_read_upload,
)
from app.security.ratelimit import enforce_rate_limit
from app.services.geoproof import evaluate_geoproof
from app.services.notifications import create_notification
from app.utils.text import utc_now_iso

router = APIRouter(prefix="/api/complaints", tags=["trust"])

VALID_STATUSES = {
    "Submitted",
    "Acknowledged",
    "Under Review",
    "Assigned",
    "Officer Response Received",
    "Verification in Progress",
    "Resolved",
    "Escalated",
    "Rejected with Explanation",
    "Closed",
}


class AdminReviewRequest(BaseModel):
    status: str
    verification_outcome: str = Field(
        default="unverified",
        pattern="^(unverified|verified_issue|dismissed|explained_authorized)$",
    )
    resolution_explanation: str | None = Field(default=None, max_length=2000)
    notes: str | None = Field(default=None, max_length=1500)


class ComplaintFeedbackRequest(BaseModel):
    confirmed_resolved: bool
    rating: int = Field(..., ge=1, le=5)
    comment: str = Field(default="", max_length=1000)


def _serialize_complaint(row, *, include_private: bool = False) -> dict:
    item = {
        "id": row["id"],
        "case_id": row["case_id"],
        "office_id": row["office_id"],
        "office_name": row["office_name"] if "office_name" in row.keys() else None,
        "officer_id": row["officer_id"],
        "officer_name": row["officer_name"] if "officer_name" in row.keys() else None,
        "service_id": row["service_id"],
        "service_name": row["service_name"] if "service_name" in row.keys() else None,
        "category": row["category"],
        "title": row["title"],
        "description": row["description"],
        "status": row["status"],
        "priority": row["priority"],
        "geofence_status": row["geofence_status"],
        "reported_officer_attendance_status": (
            row["reported_officer_attendance_status"]
            if "reported_officer_attendance_status" in row.keys()
            else "unknown"
        ),
        "distance_from_office_m": row["distance_from_office_m"],
        "gps_accuracy_m": row["gps_accuracy_m"],
        "integrity_flags": json.loads(row["integrity_flags_json"] or "[]"),
        "is_verified_for_score": bool(row["is_verified_for_score"]),
        "verification_outcome": row["verification_outcome"],
        "resolution_explanation": row["resolution_explanation"],
        "data_source": row["data_source"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "acknowledged_at": row["acknowledged_at"],
        "resolved_at": row["resolved_at"],
        "retention_expires_at": row["retention_expires_at"],
    }
    if include_private:
        item["citizen_alias"] = row["citizen_alias"]
        item["latitude"] = row["latitude"]
        item["longitude"] = row["longitude"]
        item["consent_given"] = bool(row["consent_given"])
    return item


def _check_case_access(row, user: dict | None, *, require_auth_for_private: bool = True) -> bool:
    if not user:
        return False
    if user["role"] == "admin":
        return True
    if user["role"] == "citizen" and row["citizen_user_id"] == user["id"]:
        return True
    if user["role"] == "officer":
        if user.get("office_id") and row["office_id"] == user["office_id"]:
            return True
    return False


@router.get("")
def list_complaints(
    case_id: str | None = None,
    status_filter: str | None = None,
    user: dict | None = Depends(get_optional_user),
):
    with db_session() as conn:
        sql = """
            SELECT c.*, o.name AS office_name, off.full_name AS officer_name, s.name AS service_name
            FROM complaints c
            JOIN offices o ON o.id = c.office_id
            LEFT JOIN officers off ON off.id = c.officer_id
            LEFT JOIN services s ON s.id = c.service_id
            WHERE 1=1
        """
        params: list = []
        if case_id:
            sql += " AND UPPER(c.case_id) = ?"
            params.append(case_id.strip().upper())
        if status_filter and status_filter in VALID_STATUSES:
            sql += " AND c.status = ?"
            params.append(status_filter)

        # Enforce strict data visibility by role
        if user and user["role"] == "admin":
            pass
        elif user and user["role"] == "officer":
            sql += " AND c.office_id = ?"
            params.append(user.get("office_id") or -1)
        elif user and user["role"] == "citizen":
            sql += " AND (c.citizen_user_id = ? OR c.data_source = 'SIMULATED')"
            params.append(user["id"])
        else:
            # Public/unauthenticated view only shows anonymized simulated demo cases or exact case_id lookup
            if not case_id:
                sql += " AND c.data_source = 'SIMULATED'"

        sql += " ORDER BY c.created_at DESC"
        rows = conn.execute(sql, tuple(params)).fetchall()

    results = []
    for row in rows:
        priv = _check_case_access(row, user)
        results.append(_serialize_complaint(row, include_private=priv))

    return {
        "disclaimer": (
            "Citizen reports are treated as allegations until independently verified. "
            "Unverified reports NEVER affect officer trust scores."
        ),
        "complaints": results,
    }


@router.post("", status_code=status.HTTP_201_CREATED)
async def submit_complaint(
    request: Request,
    office_id: int = Form(...),
    title: str = Form(...),
    description: str = Form(...),
    officer_id: int | None = Form(default=None),
    service_id: int | None = Form(default=None),
    category: str = Form(default="officer_availability"),
    latitude: float | None = Form(default=None),
    longitude: float | None = Form(default=None),
    gps_accuracy_m: float | None = Form(default=None),
    consent_given: bool = Form(default=False),
    photo: UploadFile | None = File(default=None),
    user: dict | None = Depends(get_optional_user),
):
    enforce_rate_limit(request, scope="complaint_submit", max_requests=10, window_seconds=60)
    if not consent_given:
        raise HTTPException(
            status_code=400,
            detail="Explicit citizen consent is required to record this report and any optional metadata.",
        )
    if len(title.strip()) < 4 or len(description.strip()) < 10:
        raise HTTPException(
            status_code=400,
            detail="Please provide a clear title (4+ chars) and factual description (10+ chars).",
        )

    evidence_meta = None
    if photo is not None and photo.filename:
        content, filename, mime_type, sha256_hash = await validate_and_read_upload(
            photo, allowed_map=ALLOWED_EVIDENCE_TYPES
        )
        ext = Path(filename).suffix.lower()
        stored_filename, retention = store_private_file(content, ext)
        evidence_meta = {
            "original_filename": filename,
            "stored_filename": stored_filename,
            "mime_type": mime_type,
            "size_bytes": len(content),
            "sha256_hash": sha256_hash,
            "retention_expires_at": retention,
        }

    now = utc_now_iso()
    retention_exp = (
        datetime.now(timezone.utc) + timedelta(days=DEFAULT_EVIDENCE_RETENTION_DAYS)
    ).replace(microsecond=0).isoformat()
    case_id = f"JD-2026-{secrets.randbelow(9000) + 1000}-{secrets.token_hex(2).upper()}"

    with db_session() as conn:
        office = conn.execute("SELECT * FROM offices WHERE id = ?", (office_id,)).fetchone()
        if not office:
            raise HTTPException(status_code=404, detail="Selected office not found.")
        reported_officer_status = "unknown"
        if officer_id is not None:
            off_row = conn.execute(
                "SELECT id, user_id, attendance_status FROM officers WHERE id = ? AND office_id = ?",
                (officer_id, office_id),
            ).fetchone()
            if not off_row:
                raise HTTPException(status_code=400, detail="Selected officer does not belong to this office.")
            if user and user.get("role") == "officer" and off_row["user_id"] == user.get("id"):
                raise HTTPException(
                    status_code=403,
                    detail="Officers cannot submit citizen allegations against themselves.",
                )
            reported_officer_status = off_row["attendance_status"] or "unknown"

        geo = evaluate_geoproof(
            conn,
            office_row=office,
            officer_id=officer_id,
            citizen_user_id=user["id"] if user else None,
            latitude=latitude,
            longitude=longitude,
            gps_accuracy_m=gps_accuracy_m,
        )

        cur = conn.execute(
            """
            INSERT INTO complaints (
                case_id, citizen_user_id, citizen_alias, office_id, officer_id, service_id,
                category, title, description, status, priority,
                latitude, longitude, gps_accuracy_m, distance_from_office_m, geofence_status,
                reported_officer_attendance_status,
                integrity_flags_json, consent_given, is_verified_for_score, verification_outcome,
                data_source, retention_expires_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Submitted', 'normal',
                      ?, ?, ?, ?, ?, ?, ?, 1, 0, 'unverified',
                      'CITIZEN_REPORT', ?, ?, ?)
            """,
            (
                case_id,
                user["id"] if user else None,
                user["full_name"] if user else "Anonymous Citizen",
                office_id,
                officer_id,
                service_id,
                category.strip()[:60],
                title.strip()[:180],
                description.strip()[:2000],
                latitude,
                longitude,
                gps_accuracy_m,
                geo["distance_from_office_m"],
                geo["geofence_status"],
                reported_officer_status,
                json.dumps(geo["integrity_flags"]),
                retention_exp,
                now,
                now,
            ),
        )
        db_cid = cur.lastrowid

        if evidence_meta:
            conn.execute(
                """
                INSERT INTO evidence_files (
                    complaint_id, uploaded_by_user_id, uploader_role, purpose,
                    original_filename, stored_filename, mime_type, size_bytes,
                    sha256_hash, retention_expires_at, created_at
                ) VALUES (?, ?, ?, 'geoproof_photo', ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    db_cid,
                    user["id"] if user else None,
                    user["role"] if user else "citizen",
                    evidence_meta["original_filename"],
                    evidence_meta["stored_filename"],
                    evidence_meta["mime_type"],
                    evidence_meta["size_bytes"],
                    evidence_meta["sha256_hash"],
                    evidence_meta["retention_expires_at"],
                    now,
                ),
            )

        append_complaint_event(
            conn,
            db_cid,
            user["id"] if user else None,
            user["role"] if user else "citizen",
            "case_submitted",
            None,
            "Submitted",
            (
                f"Report submitted (officer_status_at_report={reported_officer_status}, "
                f"geofence={geo['geofence_status']}). Treated as allegation awaiting verification."
            ),
            now,
        )
        create_notification(
            conn,
            target_role="admin",
            title=f"New Case Submitted: {case_id}",
            message=f"{office['name']}: {title.strip()[:120]} (Awaiting verification)",
            category="new_case",
            related_case_id=case_id,
        )
        write_audit_log(
            conn,
            user["id"] if user else None,
            user["role"] if user else "citizen",
            "complaint_submitted",
            "complaint",
            case_id,
            {"geofence_status": geo["geofence_status"], "has_evidence": evidence_meta is not None},
        )
        row = conn.execute(
            """
            SELECT c.*, o.name AS office_name, off.full_name AS officer_name, s.name AS service_name
            FROM complaints c
            JOIN offices o ON o.id = c.office_id
            LEFT JOIN officers off ON off.id = c.officer_id
            LEFT JOIN services s ON s.id = c.service_id
            WHERE c.id = ?
            """,
            (db_cid,),
        ).fetchone()

    return {
        "complaint": _serialize_complaint(row, include_private=True),
        "geoproof": geo,
        "evidence_attached": bool(evidence_meta),
        "evidence_sha256": evidence_meta["sha256_hash"] if evidence_meta else None,
    }


@router.get("/{case_id}")
def get_complaint_detail(case_id: str, user: dict | None = Depends(get_optional_user)):
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT c.*, o.name AS office_name, off.full_name AS officer_name, s.name AS service_name
            FROM complaints c
            JOIN offices o ON o.id = c.office_id
            LEFT JOIN officers off ON off.id = c.officer_id
            LEFT JOIN services s ON s.id = c.service_id
            WHERE UPPER(c.case_id) = ?
            """,
            (case_id.strip().upper(),),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Case not found.")

        can_view_private = _check_case_access(row, user)
        events = [
            {
                "id": e["id"],
                "actor_role": e["actor_role"],
                "action": e["action"],
                "from_status": e["from_status"],
                "to_status": e["to_status"],
                "notes": e["notes"],
                "prev_hash": e["prev_hash"],
                "event_hash": e["event_hash"],
                "created_at": e["created_at"],
            }
            for e in conn.execute(
                "SELECT * FROM complaint_events WHERE complaint_id = ? ORDER BY id ASC",
                (row["id"],),
            ).fetchall()
        ]
        responses = [
            {
                "id": r["id"],
                "reason_category": r["reason_category"],
                "explanation": r["explanation"],
                "has_evidence": r["evidence_file_id"] is not None,
                "evidence_file_id": r["evidence_file_id"] if can_view_private else None,
                "created_at": r["created_at"],
            }
            for r in conn.execute(
                "SELECT * FROM officer_responses WHERE complaint_id = ? ORDER BY created_at DESC",
                (row["id"],),
            ).fetchall()
        ]
        evidence = []
        if can_view_private:
            evidence = [
                {
                    "id": f["id"],
                    "purpose": f["purpose"],
                    "original_filename": f["original_filename"],
                    "mime_type": f["mime_type"],
                    "size_bytes": f["size_bytes"],
                    "sha256_hash": f["sha256_hash"],
                    "retention_expires_at": f["retention_expires_at"],
                    "created_at": f["created_at"],
                }
                for f in conn.execute(
                    "SELECT * FROM evidence_files WHERE complaint_id = ? ORDER BY created_at ASC",
                    (row["id"],),
                ).fetchall()
            ]
        chain = verify_complaint_chain(conn, row["id"])

    return {
        "complaint": _serialize_complaint(row, include_private=can_view_private),
        "timeline": events,
        "officer_responses": responses,
        "evidence_metadata": evidence,
        "chain_integrity": chain,
        "private_fields_visible": can_view_private,
    }


@router.get("/{case_id}/evidence/{file_id}")
def download_private_evidence(
    case_id: str,
    file_id: int,
    user: dict = Depends(get_current_user),
):
    with db_session() as conn:
        case_row = conn.execute(
            "SELECT * FROM complaints WHERE UPPER(case_id) = ?",
            (case_id.strip().upper(),),
        ).fetchone()
        if not case_row:
            raise HTTPException(status_code=404, detail="Case not found.")
        if not _check_case_access(case_row, user):
            raise HTTPException(status_code=403, detail="Not authorized to access this private evidence.")
        f_row = conn.execute(
            "SELECT * FROM evidence_files WHERE id = ? AND complaint_id = ?",
            (file_id, case_row["id"]),
        ).fetchone()
        if not f_row:
            raise HTTPException(status_code=404, detail="Evidence file not found.")
        write_audit_log(
            conn, user["id"], user["role"], "evidence_accessed", "evidence", str(file_id), {"case_id": case_row["case_id"]}
        )

    path = resolve_private_file(f_row["stored_filename"])
    return FileResponse(
        path=path,
        media_type=f_row["mime_type"],
        filename=f_row["original_filename"],
        headers={"Cache-Control": "no-store"},
    )


@router.post("/{case_id}/officer-response")
async def submit_officer_response(
    case_id: str,
    reason_category: str = Form(...),
    explanation: str = Form(...),
    evidence: UploadFile | None = File(default=None),
    user: dict = Depends(require_role("officer", "admin")),
):
    allowed_reasons = {
        "authorized_field_duty",
        "official_meeting",
        "emergency",
        "approved_leave",
        "temporary_assignment",
        "other_legitimate",
    }
    if reason_category not in allowed_reasons:
        raise HTTPException(status_code=400, detail="Invalid officer explanation category.")
    if len(explanation.strip()) < 10:
        raise HTTPException(status_code=400, detail="Please provide a factual explanation (10+ characters).")

    evidence_meta = None
    if evidence is not None and evidence.filename:
        content, filename, mime_type, sha256_hash = await validate_and_read_upload(
            evidence, allowed_map=ALLOWED_EVIDENCE_TYPES
        )
        stored_filename, retention = store_private_file(content, Path(filename).suffix.lower())
        evidence_meta = (filename, stored_filename, mime_type, len(content), sha256_hash, retention)

    now = utc_now_iso()
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM complaints WHERE UPPER(case_id) = ?",
            (case_id.strip().upper(),),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Case not found.")
        if user["role"] == "officer" and row["office_id"] != user.get("office_id"):
            raise HTTPException(status_code=403, detail="Officers may only respond to cases for their assigned office.")

        ev_id = None
        if evidence_meta:
            cur_ev = conn.execute(
                """
                INSERT INTO evidence_files (
                    complaint_id, uploaded_by_user_id, uploader_role, purpose,
                    original_filename, stored_filename, mime_type, size_bytes,
                    sha256_hash, retention_expires_at, created_at
                ) VALUES (?, ?, ?, 'officer_response', ?, ?, ?, ?, ?, ?, ?)
                """,
                (row["id"], user["id"], user["role"], *evidence_meta, now),
            )
            ev_id = cur_ev.lastrowid

        conn.execute(
            """
            INSERT INTO officer_responses (
                complaint_id, officer_id, submitted_by_user_id,
                reason_category, explanation, evidence_file_id, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (row["id"], row["officer_id"], user["id"], reason_category, explanation.strip()[:2000], ev_id, now),
        )
        old_status = row["status"]
        conn.execute(
            "UPDATE complaints SET status = 'Officer Response Received', updated_at = ? WHERE id = ?",
            (now, row["id"]),
        )
        append_complaint_event(
            conn,
            row["id"],
            user["id"],
            user["role"],
            "officer_response_submitted",
            old_status,
            "Officer Response Received",
            f"Officer submitted explanation ({reason_category}).",
            now,
        )
        if row["citizen_user_id"]:
            create_notification(
                conn,
                user_id=row["citizen_user_id"],
                title=f"Officer Response Received: {row['case_id']}",
                message="An officer explanation has been recorded and awaits administrative review.",
                category="case_update",
                related_case_id=row["case_id"],
            )
        write_audit_log(
            conn, user["id"], user["role"], "officer_response_submitted", "complaint", row["case_id"],
            {"reason_category": reason_category},
        )
    return {"status": "Officer Response Received", "case_id": row["case_id"]}


@router.patch("/{case_id}/review")
def admin_review_case(
    case_id: str,
    payload: AdminReviewRequest,
    user: dict = Depends(require_role("admin")),
):
    if payload.status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid case status.")

    now = utc_now_iso()
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM complaints WHERE UPPER(case_id) = ?",
            (case_id.strip().upper(),),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Case not found.")

        old_status = row["status"]
        # Strictly enforce fairness: only 'verified_issue' affects trust scorecards!
        is_verified_for_score = 1 if payload.verification_outcome == "verified_issue" else 0
        ack_at = row["acknowledged_at"] or (now if payload.status != "Submitted" else None)
        res_at = now if payload.status in ("Resolved", "Closed", "Rejected with Explanation") else row["resolved_at"]

        conn.execute(
            """
            UPDATE complaints
            SET status = ?, verification_outcome = ?, is_verified_for_score = ?,
                resolution_explanation = COALESCE(?, resolution_explanation),
                assigned_reviewer_id = ?, acknowledged_at = ?, resolved_at = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                payload.status,
                payload.verification_outcome,
                is_verified_for_score,
                payload.resolution_explanation,
                user["id"],
                ack_at,
                res_at,
                now,
                row["id"],
            ),
        )
        append_complaint_event(
            conn,
            row["id"],
            user["id"],
            user["role"],
            "admin_review_updated",
            old_status,
            payload.status,
            payload.notes or payload.resolution_explanation or f"Outcome: {payload.verification_outcome}",
            now,
        )
        if row["citizen_user_id"]:
            create_notification(
                conn,
                user_id=row["citizen_user_id"],
                title=f"Case Update: {row['case_id']}",
                message=f"Status changed to {payload.status} ({payload.verification_outcome}).",
                category="case_update",
                related_case_id=row["case_id"],
            )
        write_audit_log(
            conn,
            user["id"],
            user["role"],
            "complaint_reviewed",
            "complaint",
            row["case_id"],
            {"status": payload.status, "verification_outcome": payload.verification_outcome},
        )
    return {
        "case_id": row["case_id"],
        "status": payload.status,
        "verification_outcome": payload.verification_outcome,
        "is_verified_for_score": bool(is_verified_for_score),
    }


@router.post("/{case_id}/feedback")
def submit_case_feedback(
    case_id: str,
    payload: ComplaintFeedbackRequest,
    user: dict | None = Depends(get_optional_user),
):
    now = utc_now_iso()
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM complaints WHERE UPPER(case_id) = ?",
            (case_id.strip().upper(),),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Case not found.")
        conn.execute(
            """
            INSERT INTO citizen_feedback (
                user_id, complaint_id, office_id, service_id, rating,
                category, comment, confirmed_resolved, moderation_status, created_at
            ) VALUES (?, ?, ?, ?, ?, 'case_resolution', ?, ?, 'visible', ?)
            """,
            (
                user["id"] if user else None,
                row["id"],
                row["office_id"],
                row["service_id"],
                payload.rating,
                payload.comment.strip()[:1000],
                1 if payload.confirmed_resolved else 0,
                now,
            ),
        )
        append_complaint_event(
            conn,
            row["id"],
            user["id"] if user else None,
            user["role"] if user else "citizen",
            "citizen_feedback_submitted",
            row["status"],
            row["status"],
            f"Citizen rating: {payload.rating}/5 (confirmed_resolved={payload.confirmed_resolved}).",
            now,
        )
    return {"status": "recorded", "case_id": row["case_id"]}
