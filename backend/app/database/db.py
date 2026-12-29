"""SQLite database connection, schema initialization, and hash-chained audit events."""

import hashlib
import json
import sqlite3
import threading
from contextlib import contextmanager
from typing import Any, Iterator

from app.core.config import DB_PATH
from app.utils.text import utc_now_iso

_SCHEMA_LOCK = threading.Lock()
_INITIALIZED = False


def get_connection(db_path=None) -> sqlite3.Connection:
    target = str(db_path or DB_PATH)
    conn = sqlite3.connect(target, timeout=15.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


@contextmanager
def db_session(db_path=None) -> Iterator[sqlite3.Connection]:
    conn = get_connection(db_path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS departments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    data_source TEXT NOT NULL DEFAULT 'SIMULATED',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS offices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    department_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    address TEXT NOT NULL,
    district TEXT NOT NULL,
    contact_info TEXT,
    working_hours TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    geofence_radius_m INTEGER NOT NULL DEFAULT 150,
    coordinates_source TEXT NOT NULL DEFAULT 'UNAVAILABLE',
    data_source TEXT NOT NULL DEFAULT 'SIMULATED',
    last_updated TEXT NOT NULL,
    FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('citizen', 'officer', 'admin')),
    office_id INTEGER,
    password_hash TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 0,
    preferred_language TEXT NOT NULL DEFAULT 'en',
    privacy_minimize_logs INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    FOREIGN KEY (office_id) REFERENCES offices(id)
);

CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    department_id INTEGER NOT NULL,
    office_id INTEGER,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    eligibility_notes TEXT NOT NULL,
    required_documents_json TEXT NOT NULL,
    steps_json TEXT NOT NULL,
    official_portal_note TEXT NOT NULL,
    fees_note TEXT NOT NULL,
    timeline_note TEXT NOT NULL,
    delay_risk_note TEXT NOT NULL,
    is_verified INTEGER NOT NULL DEFAULT 0,
    data_source TEXT NOT NULL DEFAULT 'GENERAL_GUIDANCE',
    life_events_json TEXT NOT NULL DEFAULT '[]',
    related_service_codes_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL,
    FOREIGN KEY (department_id) REFERENCES departments(id),
    FOREIGN KEY (office_id) REFERENCES offices(id)
);

CREATE TABLE IF NOT EXISTS office_working_hours (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    office_id INTEGER NOT NULL,
    day_of_week TEXT NOT NULL,
    open_time TEXT,
    close_time TEXT,
    is_closed INTEGER NOT NULL DEFAULT 0,
    notes TEXT,
    FOREIGN KEY (office_id) REFERENCES offices(id)
);

CREATE TABLE IF NOT EXISTS officers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    office_id INTEGER NOT NULL,
    department_id INTEGER NOT NULL,
    full_name TEXT NOT NULL,
    designation TEXT NOT NULL,
    counter_label TEXT,
    attendance_status TEXT NOT NULL DEFAULT 'unknown' CHECK (
        attendance_status IN (
            'present',
            'absent',
            'authorized_leave',
            'field_duty',
            'in_meeting',
            'temporarily_unavailable',
            'unknown'
        )
    ),
    availability_note TEXT,
    service_status TEXT NOT NULL DEFAULT 'unknown' CHECK (
        service_status IN ('available', 'limited', 'unavailable', 'unknown')
    ),
    data_source TEXT NOT NULL DEFAULT 'SIMULATED',
    attendance_verified INTEGER NOT NULL DEFAULT 0,
    last_updated TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (office_id) REFERENCES offices(id),
    FOREIGN KEY (department_id) REFERENCES departments(id)
);

CREATE TABLE IF NOT EXISTS attendance_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    officer_id INTEGER NOT NULL,
    office_id INTEGER NOT NULL,
    status TEXT NOT NULL,
    provider_name TEXT NOT NULL,
    data_source TEXT NOT NULL DEFAULT 'SIMULATED',
    recorded_at TEXT NOT NULL,
    notes TEXT,
    FOREIGN KEY (officer_id) REFERENCES officers(id),
    FOREIGN KEY (office_id) REFERENCES offices(id)
);

CREATE TABLE IF NOT EXISTS service_availability (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    office_id INTEGER NOT NULL,
    service_id INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('available', 'delayed', 'suspended', 'unknown')),
    counter_count INTEGER,
    queue_length INTEGER,
    est_wait_minutes INTEGER,
    current_token TEXT,
    data_source TEXT NOT NULL DEFAULT 'SIMULATED',
    updated_at TEXT NOT NULL,
    UNIQUE (office_id, service_id),
    FOREIGN KEY (office_id) REFERENCES offices(id),
    FOREIGN KEY (service_id) REFERENCES services(id)
);

CREATE TABLE IF NOT EXISTS service_disruptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    office_id INTEGER NOT NULL,
    service_id INTEGER,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resolved')),
    data_source TEXT NOT NULL DEFAULT 'ADMIN_REPORTED',
    created_by_user_id INTEGER,
    created_at TEXT NOT NULL,
    resolved_at TEXT,
    FOREIGN KEY (office_id) REFERENCES offices(id),
    FOREIGN KEY (service_id) REFERENCES services(id),
    FOREIGN KEY (created_by_user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS complaints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    case_id TEXT UNIQUE NOT NULL,
    citizen_user_id INTEGER,
    citizen_alias TEXT NOT NULL,
    office_id INTEGER NOT NULL,
    officer_id INTEGER,
    service_id INTEGER,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    status TEXT NOT NULL CHECK (
        status IN (
            'Submitted',
            'Acknowledged',
            'Under Review',
            'Assigned',
            'Officer Response Received',
            'Verification in Progress',
            'Resolved',
            'Escalated',
            'Rejected with Explanation',
            'Closed'
        )
    ),
    priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
    assigned_reviewer_id INTEGER,
    latitude REAL,
    longitude REAL,
    gps_accuracy_m REAL,
    distance_from_office_m REAL,
    geofence_status TEXT NOT NULL DEFAULT 'not_provided',
    reported_officer_attendance_status TEXT NOT NULL DEFAULT 'unknown',
    integrity_flags_json TEXT NOT NULL DEFAULT '[]',
    consent_given INTEGER NOT NULL DEFAULT 0,
    is_verified_for_score INTEGER NOT NULL DEFAULT 0,
    verification_outcome TEXT NOT NULL DEFAULT 'unverified' CHECK (
        verification_outcome IN ('unverified', 'verified_issue', 'dismissed', 'explained_authorized')
    ),
    resolution_explanation TEXT,
    data_source TEXT NOT NULL DEFAULT 'CITIZEN_REPORT',
    retention_expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    acknowledged_at TEXT,
    resolved_at TEXT,
    FOREIGN KEY (citizen_user_id) REFERENCES users(id),
    FOREIGN KEY (office_id) REFERENCES offices(id),
    FOREIGN KEY (officer_id) REFERENCES officers(id),
    FOREIGN KEY (service_id) REFERENCES services(id),
    FOREIGN KEY (assigned_reviewer_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS evidence_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER,
    uploaded_by_user_id INTEGER,
    uploader_role TEXT NOT NULL,
    purpose TEXT NOT NULL CHECK (purpose IN ('geoproof_photo', 'officer_response', 'document_analysis')),
    original_filename TEXT NOT NULL,
    stored_filename TEXT UNIQUE NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    sha256_hash TEXT NOT NULL,
    retention_expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (complaint_id) REFERENCES complaints(id),
    FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS officer_responses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL,
    officer_id INTEGER,
    submitted_by_user_id INTEGER NOT NULL,
    reason_category TEXT NOT NULL CHECK (
        reason_category IN (
            'authorized_field_duty',
            'official_meeting',
            'emergency',
            'approved_leave',
            'temporary_assignment',
            'other_legitimate'
        )
    ),
    explanation TEXT NOT NULL,
    evidence_file_id INTEGER,
    created_at TEXT NOT NULL,
    FOREIGN KEY (complaint_id) REFERENCES complaints(id),
    FOREIGN KEY (officer_id) REFERENCES officers(id),
    FOREIGN KEY (submitted_by_user_id) REFERENCES users(id),
    FOREIGN KEY (evidence_file_id) REFERENCES evidence_files(id)
);

CREATE TABLE IF NOT EXISTS complaint_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    complaint_id INTEGER NOT NULL,
    actor_user_id INTEGER,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    from_status TEXT,
    to_status TEXT,
    notes TEXT,
    prev_hash TEXT NOT NULL,
    event_hash TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (complaint_id) REFERENCES complaints(id),
    FOREIGN KEY (actor_user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS application_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    service_id INTEGER,
    language TEXT NOT NULL DEFAULT 'en',
    problem_summary TEXT NOT NULL,
    draft_type TEXT NOT NULL,
    draft_content TEXT NOT NULL,
    checklist_json TEXT NOT NULL DEFAULT '[]',
    source TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (service_id) REFERENCES services(id)
);

CREATE TABLE IF NOT EXISTS citizen_feedback (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    complaint_id INTEGER,
    office_id INTEGER,
    service_id INTEGER,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    category TEXT NOT NULL,
    comment TEXT NOT NULL,
    confirmed_resolved INTEGER,
    moderation_status TEXT NOT NULL DEFAULT 'visible' CHECK (moderation_status IN ('visible', 'flagged', 'hidden')),
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (complaint_id) REFERENCES complaints(id),
    FOREIGN KEY (office_id) REFERENCES offices(id),
    FOREIGN KEY (service_id) REFERENCES services(id)
);

CREATE TABLE IF NOT EXISTS surveys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    options_json TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS survey_responses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    survey_id INTEGER NOT NULL,
    user_id INTEGER,
    selected_option TEXT NOT NULL,
    comment TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (survey_id) REFERENCES surveys(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    target_role TEXT,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    category TEXT NOT NULL,
    related_case_id TEXT,
    is_read INTEGER NOT NULL DEFAULT 0,
    channel TEXT NOT NULL DEFAULT 'in_app',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_user_id INTEGER,
    actor_role TEXT NOT NULL,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    details_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    FOREIGN KEY (actor_user_id) REFERENCES users(id)
);

CREATE INDEX IF NOT EXISTS idx_offices_dept ON offices(department_id);
CREATE INDEX IF NOT EXISTS idx_officers_office ON officers(office_id);
CREATE INDEX IF NOT EXISTS idx_services_dept ON services(department_id);
CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_office ON complaints(office_id);
CREATE INDEX IF NOT EXISTS idx_complaints_citizen ON complaints(citizen_user_id);
CREATE INDEX IF NOT EXISTS idx_complaint_events_cid ON complaint_events(complaint_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);
"""


def _run_migrations(conn: sqlite3.Connection) -> None:
    """Apply safe, idempotent schema migrations for existing SQLite databases."""
    cols = {
        row["name"]
        for row in conn.execute("PRAGMA table_info(complaints)").fetchall()
    }
    if "reported_officer_attendance_status" not in cols:
        conn.execute(
            "ALTER TABLE complaints ADD COLUMN reported_officer_attendance_status TEXT NOT NULL DEFAULT 'unknown'"
        )


def init_db(db_path=None) -> None:
    global _INITIALIZED
    with _SCHEMA_LOCK:
        with db_session(db_path) as conn:
            conn.executescript(SCHEMA_SQL)
            _run_migrations(conn)
        _INITIALIZED = True


def compute_event_hash(
    prev_hash: str,
    complaint_id: int,
    actor_role: str,
    action: str,
    from_status: str | None,
    to_status: str | None,
    notes: str | None,
    created_at: str,
) -> str:
    payload = json.dumps(
        {
            "prev_hash": prev_hash,
            "complaint_id": complaint_id,
            "actor_role": actor_role,
            "action": action,
            "from_status": from_status,
            "to_status": to_status,
            "notes": notes or "",
            "created_at": created_at,
        },
        sort_keys=True,
        ensure_ascii=False,
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def append_complaint_event(
    conn: sqlite3.Connection,
    complaint_id: int,
    actor_user_id: int | None,
    actor_role: str,
    action: str,
    from_status: str | None = None,
    to_status: str | None = None,
    notes: str | None = None,
    created_at: str | None = None,
) -> dict[str, Any]:
    ts = created_at or utc_now_iso()
    last = conn.execute(
        "SELECT event_hash FROM complaint_events WHERE complaint_id = ? ORDER BY id DESC LIMIT 1",
        (complaint_id,),
    ).fetchone()
    prev_hash = last["event_hash"] if last else "GENESIS"
    event_hash = compute_event_hash(
        prev_hash, complaint_id, actor_role, action, from_status, to_status, notes, ts
    )
    conn.execute(
        """
        INSERT INTO complaint_events (
            complaint_id, actor_user_id, actor_role, action,
            from_status, to_status, notes, prev_hash, event_hash, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            complaint_id,
            actor_user_id,
            actor_role,
            action,
            from_status,
            to_status,
            notes,
            prev_hash,
            event_hash,
            ts,
        ),
    )
    return {"prev_hash": prev_hash, "event_hash": event_hash, "created_at": ts}


def verify_complaint_chain(conn: sqlite3.Connection, complaint_id: int) -> dict[str, Any]:
    rows = conn.execute(
        "SELECT * FROM complaint_events WHERE complaint_id = ? ORDER BY id ASC",
        (complaint_id,),
    ).fetchall()
    expected_prev = "GENESIS"
    for row in rows:
        if row["prev_hash"] != expected_prev:
            return {"intact": False, "event_count": len(rows), "broken_event_id": row["id"]}
        recomputed = compute_event_hash(
            row["prev_hash"],
            row["complaint_id"],
            row["actor_role"],
            row["action"],
            row["from_status"],
            row["to_status"],
            row["notes"],
            row["created_at"],
        )
        if recomputed != row["event_hash"]:
            return {"intact": False, "event_count": len(rows), "broken_event_id": row["id"]}
        expected_prev = row["event_hash"]
    return {
        "intact": True,
        "event_count": len(rows),
        "head_hash": expected_prev if rows else None,
        "note": (
            "Hash-chained event log provides tamper evidence within this database; "
            "it is not a substitute for external immutable anchoring."
        ),
    }


def write_audit_log(
    conn: sqlite3.Connection,
    actor_user_id: int | None,
    actor_role: str,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    conn.execute(
        """
        INSERT INTO audit_logs (
            actor_user_id, actor_role, action, resource_type,
            resource_id, details_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (
            actor_user_id,
            actor_role,
            action,
            resource_type,
            str(resource_id) if resource_id is not None else None,
            json.dumps(details or {}, ensure_ascii=False),
            utc_now_iso(),
        ),
    )
