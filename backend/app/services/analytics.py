"""Transparent governance analytics, Trust Scorecards, Predictive Intelligence, and Digital Twin."""

import csv
import io
from datetime import datetime
from typing import Any

from app.database.db import db_session
from app.utils.text import utc_now_iso


def _hours_between(start_iso: str | None, end_iso: str | None) -> float | None:
    if not start_iso or not end_iso:
        return None
    try:
        t1 = datetime.fromisoformat(start_iso.replace("Z", "+00:00"))
        t2 = datetime.fromisoformat(end_iso.replace("Z", "+00:00"))
        return max(0.0, (t2 - t1).total_seconds() / 3600.0)
    except Exception:
        return None


def compute_trust_scorecards() -> dict[str, Any]:
    """Compute office-level indicators strictly EXCLUDING unverified allegations."""
    with db_session() as conn:
        offices = conn.execute(
            """
            SELECT o.id, o.code, o.name, d.name AS department_name, o.data_source
            FROM offices o
            JOIN departments d ON d.id = o.department_id
            ORDER BY o.id ASC
            """
        ).fetchall()

        scorecards: list[dict[str, Any]] = []
        for off in offices:
            oid = off["id"]
            all_cases = conn.execute(
                "SELECT * FROM complaints WHERE office_id = ?", (oid,)
            ).fetchall()
            verified_issues = [c for c in all_cases if c["is_verified_for_score"] == 1]
            unverified_count = sum(1 for c in all_cases if c["verification_outcome"] == "unverified")
            explained_count = sum(1 for c in all_cases if c["verification_outcome"] == "explained_authorized")
            dismissed_count = sum(1 for c in all_cases if c["verification_outcome"] == "dismissed")
            resolved_cases = [c for c in all_cases if c["resolved_at"]]
            ack_hours = [
                h for h in (_hours_between(c["created_at"], c["acknowledged_at"]) for c in all_cases) if h is not None
            ]
            res_hours = [
                h for h in (_hours_between(c["created_at"], c["resolved_at"]) for c in resolved_cases) if h is not None
            ]
            disruptions = conn.execute(
                "SELECT COUNT(*) AS cnt FROM service_disruptions WHERE office_id = ?", (oid,)
            ).fetchone()["cnt"]
            feedback_rows = conn.execute(
                "SELECT rating FROM citizen_feedback WHERE office_id = ? AND moderation_status = 'visible'",
                (oid,),
            ).fetchall()
            avg_rating = (
                round(sum(r["rating"] for r in feedback_rows) / len(feedback_rows), 2)
                if feedback_rows
                else None
            )
            officers = conn.execute(
                "SELECT attendance_status FROM officers WHERE office_id = ?", (oid,)
            ).fetchall()
            attendance_breakdown: dict[str, int] = {}
            for o in officers:
                st = o["attendance_status"] or "unknown"
                attendance_breakdown[st] = attendance_breakdown.get(st, 0) + 1
            present_or_field = attendance_breakdown.get("present", 0) + attendance_breakdown.get("field_duty", 0)
            # Only compute a numeric reliability index when there is verified observation context
            verified_obs = len(verified_issues) + len(resolved_cases) + len(feedback_rows)
            reliability_index = None
            if verified_obs >= 2:
                base = 100.0 - (len(verified_issues) * 8.0) - (disruptions * 5.0)
                if avg_rating is not None:
                    base = (base * 0.7) + ((avg_rating / 5.0) * 100.0 * 0.3)
                reliability_index = round(max(0.0, min(100.0, base)), 1)

            scorecards.append({
                "office_id": oid,
                "office_code": off["code"],
                "office_name": off["name"],
                "department_name": off["department_name"],
                "data_source": "SIMULATED_DEMO_AND_VERIFIED_RECORDS",
                "reporting_period": "All demo records to date",
                "verified_issues_count": len(verified_issues),
                "unverified_allegations_excluded": unverified_count,
                "explained_authorized_count": explained_count,
                "dismissed_count": dismissed_count,
                "total_cases_observed": len(all_cases),
                "resolved_cases_count": len(resolved_cases),
                "pending_cases_count": sum(
                    1 for c in all_cases if c["status"] not in ("Resolved", "Closed", "Rejected with Explanation")
                ),
                "avg_acknowledgement_hours": round(sum(ack_hours) / len(ack_hours), 2) if ack_hours else None,
                "avg_resolution_hours": round(sum(res_hours) / len(res_hours), 2) if res_hours else None,
                "service_disruptions_count": disruptions,
                "citizen_feedback_count": len(feedback_rows),
                "avg_citizen_rating": avg_rating,
                "officers_total": len(officers),
                "officers_present_or_field_simulated": present_or_field,
                "attendance_breakdown_simulated": attendance_breakdown,
                "service_reliability_index": reliability_index,
                "insufficient_data_for_ranking": reliability_index is None,
            })

    return {
        "generated_at": utc_now_iso(),
        "methodology": (
            "Service Reliability Index only uses verified issues (is_verified_for_score = 1), "
            "recorded disruptions, and moderated citizen feedback. "
            "Unverified citizen allegations are STRICTLY EXCLUDED from negative scoring."
        ),
        "limitations": (
            "Small simulated demonstration dataset; indices are illustrative and must NOT "
            "be used to rank offices or judge individual officers."
        ),
        "scorecards": scorecards,
    }


def compute_predictive_insights() -> dict[str, Any]:
    with db_session() as conn:
        offices = conn.execute("SELECT id, name FROM offices").fetchall()
        insights: list[dict[str, Any]] = []
        for off in offices:
            oid = off["id"]
            pending = conn.execute(
                """
                SELECT COUNT(*) AS cnt FROM complaints
                WHERE office_id = ? AND status NOT IN ('Resolved', 'Closed', 'Rejected with Explanation')
                """,
                (oid,),
            ).fetchone()["cnt"]
            active_disruptions = conn.execute(
                "SELECT COUNT(*) AS cnt FROM service_disruptions WHERE office_id = ? AND status = 'active'",
                (oid,),
            ).fetchone()["cnt"]
            long_wait = conn.execute(
                "SELECT COUNT(*) AS cnt FROM service_availability WHERE office_id = ? AND COALESCE(est_wait_minutes, 0) >= 35",
                (oid,),
            ).fetchone()["cnt"]
            if pending >= 2 or active_disruptions > 0 or long_wait > 0:
                severity = "high" if (pending >= 3 or (active_disruptions > 0 and long_wait > 0)) else "moderate"
                reasons = []
                if pending >= 2:
                    reasons.append(f"{pending} unresolved/under-review cases")
                if active_disruptions > 0:
                    reasons.append(f"{active_disruptions} active disruption alert(s)")
                if long_wait > 0:
                    reasons.append(f"{long_wait} service queue(s) >= 35 min (simulated)")
                insights.append({
                    "office_id": oid,
                    "office_name": off["name"],
                    "signal_type": "operational_attention_advisory",
                    "severity": severity,
                    "confidence": "low (simulated demo volume)",
                    "supporting_facts": reasons,
                    "recommendation": (
                        "Recommend human administrative check of counter staffing and queue flow. "
                        "AI does not infer misconduct."
                    ),
                })

    return {
        "generated_at": utc_now_iso(),
        "data_source": "SIMULATED_AND_SQLITE_CASE_COUNTS",
        "safeguard": (
            "Early-warning signals recommend human review of service bottlenecks only. "
            "They never determine misconduct or impose penalties."
        ),
        "insights": insights,
    }


def compute_civic_radar() -> dict[str, Any]:
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT o.id AS office_id, o.name AS office_name, d.name AS department_name,
                   o.district, COUNT(c.id) AS total_reports,
                   SUM(CASE WHEN c.is_verified_for_score = 1 THEN 1 ELSE 0 END) AS verified_issues,
                   SUM(CASE WHEN c.verification_outcome = 'unverified' THEN 1 ELSE 0 END) AS awaiting_verification
            FROM offices o
            JOIN departments d ON d.id = o.department_id
            LEFT JOIN complaints c ON c.office_id = o.id
            GROUP BY o.id
            ORDER BY total_reports DESC
            """
        ).fetchall()
    return {
        "generated_at": utc_now_iso(),
        "privacy_note": "Aggregated counts only — no citizen identities or private evidence exposed.",
        "clusters": [dict(r) for r in rows],
    }


def compute_digital_twin() -> dict[str, Any]:
    with db_session() as conn:
        offices = conn.execute(
            """
            SELECT o.id, o.code, o.name, d.name AS department_name, o.working_hours, o.data_source
            FROM offices o
            JOIN departments d ON d.id = o.department_id
            ORDER BY o.id ASC
            """
        ).fetchall()
        twin_offices = []
        for off in offices:
            oid = off["id"]
            officers = conn.execute(
                "SELECT id, full_name, designation, counter_label, attendance_status, service_status FROM officers WHERE office_id = ?",
                (oid,),
            ).fetchall()
            queues = conn.execute(
                """
                SELECT s.name AS service_name, sa.status, sa.counter_count, sa.queue_length,
                       sa.est_wait_minutes, sa.current_token
                FROM service_availability sa
                JOIN services s ON s.id = sa.service_id
                WHERE sa.office_id = ?
                """,
                (oid,),
            ).fetchall()
            pending_cases = conn.execute(
                "SELECT COUNT(*) AS cnt FROM complaints WHERE office_id = ? AND status NOT IN ('Resolved', 'Closed', 'Rejected with Explanation')",
                (oid,),
            ).fetchone()["cnt"]
            disruptions = conn.execute(
                "SELECT COUNT(*) AS cnt FROM service_disruptions WHERE office_id = ? AND status = 'active'",
                (oid,),
            ).fetchone()["cnt"]
            total_queue = sum(q["queue_length"] or 0 for q in queues)
            twin_offices.append({
                "office_id": oid,
                "office_code": off["code"],
                "office_name": off["name"],
                "department_name": off["department_name"],
                "working_hours": off["working_hours"],
                "data_source": "SIMULATED",
                "officers": [dict(x) for x in officers],
                "counters": [dict(q) for q in queues],
                "total_queue_length": total_queue,
                "pending_cases": pending_cases,
                "active_disruptions": disruptions,
                "load_state": "high" if total_queue >= 30 or disruptions > 0 else ("moderate" if total_queue >= 12 else "normal"),
            })
    return {
        "generated_at": utc_now_iso(),
        "data_source": "SIMULATED",
        "disclaimer": "SIMULATED DIGITAL TWIN SNAPSHOT — NOT CONNECTED TO LIVE OFFICE TELEMETRY.",
        "offices": twin_offices,
    }


def predict_application_delay(service_code: str | None = None) -> dict[str, Any]:
    with db_session() as conn:
        if service_code:
            row = conn.execute(
                """
                SELECT s.name, s.code, s.delay_risk_note, sa.est_wait_minutes, sa.queue_length, sa.status
                FROM services s
                LEFT JOIN service_availability sa ON sa.service_id = s.id
                WHERE s.code = ?
                LIMIT 1
                """,
                (service_code,),
            ).fetchone()
        else:
            row = conn.execute(
                """
                SELECT s.name, s.code, s.delay_risk_note, sa.est_wait_minutes, sa.queue_length, sa.status
                FROM services s
                LEFT JOIN service_availability sa ON sa.service_id = s.id
                LIMIT 1
                """
            ).fetchone()
    if not row:
        return {
            "risk_level": "unknown",
            "confidence": "insufficient_data",
            "explanation": "No service queue data available to estimate delay risk.",
        }
    wait = row["est_wait_minutes"]
    risk = "unknown" if wait is None else ("elevated" if wait >= 35 else ("moderate" if wait >= 20 else "low"))
    return {
        "service_code": row["code"],
        "service_name": row["name"],
        "queue_status": row["status"] or "unknown",
        "simulated_wait_minutes": wait,
        "risk_level": risk,
        "confidence": "low — based on simulated demo queue data only",
        "common_causes": row["delay_risk_note"],
        "disclaimer": "Not an official government SLA or guaranteed processing time.",
    }


def generate_csv_report() -> str:
    data = compute_trust_scorecards()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "Office Code",
        "Office Name",
        "Department",
        "Data Source",
        "Verified Issues (Scored)",
        "Unverified Allegations (Excluded)",
        "Explained Authorized",
        "Resolved Cases",
        "Pending Cases",
        "Avg Ack Hours",
        "Avg Resolution Hours",
        "Avg Citizen Rating",
        "Reliability Index (Demo)",
    ])
    for s in data["scorecards"]:
        writer.writerow([
            s["office_code"],
            s["office_name"],
            s["department_name"],
            s["data_source"],
            s["verified_issues_count"],
            s["unverified_allegations_excluded"],
            s["explained_authorized_count"],
            s["resolved_cases_count"],
            s["pending_cases_count"],
            s["avg_acknowledgement_hours"] if s["avg_acknowledgement_hours"] is not None else "N/A",
            s["avg_resolution_hours"] if s["avg_resolution_hours"] is not None else "N/A",
            s["avg_citizen_rating"] if s["avg_citizen_rating"] is not None else "N/A",
            s["service_reliability_index"] if s["service_reliability_index"] is not None else "Insufficient Data",
        ])
    return buf.getvalue()
