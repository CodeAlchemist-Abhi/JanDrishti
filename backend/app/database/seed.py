"""Idempotent demo seed data for JanDrishti (explicitly labelled SIMULATED)."""

import json
from datetime import datetime, timedelta, timezone

from app.database.db import append_complaint_event, db_session, write_audit_log
from app.security.auth import hash_password
from app.utils.text import utc_now_iso

# Clearly labelled demo credentials for local hackathon presentation ONLY.
DEMO_ACCOUNTS = [
    {
        "email": "citizen@demo.jandrishti.local",
        "full_name": "Aarav Rao (Demo Citizen)",
        "role": "citizen",
        "password": "DemoCitizen#2026",
        "office_code": None,
        "description": "Public services, Before You Visit, GeoProof reporting, tracking, feedback",
    },
    {
        "email": "officer@demo.jandrishti.local",
        "full_name": "K. Madhavi (Demo Officer)",
        "role": "officer",
        "password": "DemoOfficer#2026",
        "office_code": "REV-TAD-01",
        "description": "Assigned office cases, Right to Respond explanations, supporting evidence",
    },
    {
        "email": "admin@demo.jandrishti.local",
        "full_name": "S. Prakash (Demo Admin)",
        "role": "admin",
        "password": "DemoAdmin#2026",
        "office_code": None,
        "description": "Command Centre, evidence verification, escalations, analytics, audit logs",
    },
]


def _iso_days_ago(days: int, hours: int = 0) -> str:
    dt = datetime.now(timezone.utc) - timedelta(days=days, hours=hours)
    return dt.replace(microsecond=0).isoformat()


def _iso_days_ahead(days: int) -> str:
    dt = datetime.now(timezone.utc) + timedelta(days=days)
    return dt.replace(microsecond=0).isoformat()


def seed_database(db_path=None) -> None:
    now = utc_now_iso()
    with db_session(db_path) as conn:
        existing = conn.execute("SELECT COUNT(*) AS cnt FROM departments").fetchone()["cnt"]
        if existing > 0:
            return

        # 1. Departments
        depts = [
            ("REV", "Revenue & Certificates", "Income, caste, residence, and land-related citizen certificates."),
            ("MUN", "Municipal & Civic Services", "Birth/death registration, property records, water, and sanitation."),
            ("CSO", "Civil Supplies & Welfare", "Ration cards, food security, and eligible citizen welfare guidance."),
            ("RTG", "Real Time Governance", "Citizen grievance coordination, monitoring, and accountability review."),
        ]
        dept_ids: dict[str, int] = {}
        for code, name, desc in depts:
            cur = conn.execute(
                "INSERT INTO departments (code, name, description, data_source, created_at) VALUES (?, ?, ?, 'SIMULATED', ?)",
                (code, name, desc, now),
            )
            dept_ids[code] = cur.lastrowid

        # 2. Offices (explicitly SIMULATED coordinates; one office intentionally unpinned)
        offices = [
            (
                "REV-TAD-01",
                "REV",
                "Mandal Revenue Office — Central Zone (Demo)",
                "Collectorate Complex, Main Road (Simulated Demo Address)",
                "Central District",
                "Official directory number not verified (Demo)",
                "Mon–Sat, 10:00 AM – 5:00 PM (Verify local holidays)",
                17.3850,
                78.4867,
                180,
                "SIMULATED",
            ),
            (
                "MUN-CIV-01",
                "MUN",
                "Civic Service Centre — Ward 12 (Demo)",
                "Municipal Annex Building (Simulated Demo Address)",
                "Central District",
                "Official directory number not verified (Demo)",
                "Mon–Sat, 9:30 AM – 5:00 PM (Verify local holidays)",
                17.4126,
                78.4482,
                150,
                "SIMULATED",
            ),
            (
                "CSO-WEL-01",
                "CSO",
                "Civil Supplies & Welfare Helpdesk (Demo)",
                "Block B, Public Welfare Bhavan (Simulated Demo Address)",
                "North District",
                "Official directory number not verified (Demo)",
                "Mon–Fri, 10:30 AM – 5:00 PM (Verify local holidays)",
                17.4401,
                78.4983,
                160,
                "SIMULATED",
            ),
            (
                "REV-RUR-02",
                "REV",
                "Rural Revenue Sub-Office — East Block (Demo)",
                "East Block Panchayat Complex (Simulated Demo Address)",
                "East District",
                "Official directory number not verified (Demo)",
                "Mon–Fri, 10:00 AM – 4:30 PM (Verify local holidays)",
                None,
                None,
                150,
                "UNAVAILABLE",
            ),
        ]
        office_ids: dict[str, int] = {}
        for code, dcode, name, addr, dist, contact, hours, lat, lng, rad, csrc in offices:
            cur = conn.execute(
                """
                INSERT INTO offices (
                    code, department_id, name, address, district, contact_info,
                    working_hours, latitude, longitude, geofence_radius_m,
                    coordinates_source, data_source, last_updated
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SIMULATED', ?)
                """,
                (code, dept_ids[dcode], name, addr, dist, contact, hours, lat, lng, rad, csrc, now),
            )
            oid = cur.lastrowid
            office_ids[code] = oid
            for day in ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]:
                is_closed = 1 if ("Mon–Fri" in hours and day == "Saturday") else 0
                conn.execute(
                    """
                    INSERT INTO office_working_hours (
                        office_id, day_of_week, open_time, close_time, is_closed, notes
                    ) VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        oid,
                        day,
                        None if is_closed else "10:00",
                        None if is_closed else "17:00",
                        is_closed,
                        "Simulated demo schedule — confirm official holiday list",
                    ),
                )

        # 3. Demo Users
        user_ids: dict[str, int] = {}
        for acct in DEMO_ACCOUNTS:
            oid = office_ids[acct["office_code"]] if acct["office_code"] else None
            cur = conn.execute(
                """
                INSERT INTO users (
                    email, full_name, role, office_id, password_hash, is_demo, created_at
                ) VALUES (?, ?, ?, ?, ?, 1, ?)
                """,
                (
                    acct["email"],
                    acct["full_name"],
                    acct["role"],
                    oid,
                    hash_password(acct["password"]),
                    now,
                ),
            )
            user_ids[acct["role"]] = cur.lastrowid

        # 4. Officers (SIMULATED attendance records)
        officers_seed = [
            (
                user_ids["officer"],
                "REV-TAD-01",
                "REV",
                "K. Madhavi",
                "Mandal Revenue Officer (Demo)",
                "Counter A1",
                "present",
                "Simulated attendance record shows check-in; citizen availability confirmation pending.",
                "available",
            ),
            (
                None,
                "REV-TAD-01",
                "REV",
                "R. Srinivas",
                "Revenue Inspector (Demo)",
                "Counter A2",
                "field_duty",
                "Simulated note: Marked on field verification duty.",
                "limited",
            ),
            (
                None,
                "MUN-CIV-01",
                "MUN",
                "L. Ananya",
                "Birth & Death Registrar (Demo)",
                "Counter B1",
                "present",
                "Simulated record: Available for registration desk.",
                "available",
            ),
            (
                None,
                "MUN-CIV-01",
                "MUN",
                "M. Vikram",
                "Civic Tax Officer (Demo)",
                "Counter B2",
                "in_meeting",
                "Simulated record: Attending scheduled department review.",
                "unavailable",
            ),
            (
                None,
                "CSO-WEL-01",
                "CSO",
                "P. Lakshmi",
                "Civil Supplies Officer (Demo)",
                "Counter C1",
                "authorized_leave",
                "Simulated record: Approved leave; alternate desk handles urgent queries.",
                "limited",
            ),
            (
                None,
                "REV-RUR-02",
                "REV",
                "D. Naveen",
                "Assistant Revenue Officer (Demo)",
                "Desk 1",
                "unknown",
                "No live attendance feed connected for this office.",
                "unknown",
            ),
        ]
        officer_ids: list[int] = []
        for uid, ocode, dcode, name, desig, counter, astatus, note, sstatus in officers_seed:
            cur = conn.execute(
                """
                INSERT INTO officers (
                    user_id, office_id, department_id, full_name, designation,
                    counter_label, attendance_status, availability_note, service_status,
                    data_source, attendance_verified, last_updated
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'SIMULATED', 0, ?)
                """,
                (uid, office_ids[ocode], dept_ids[dcode], name, desig, counter, astatus, note, sstatus, now),
            )
            off_id = cur.lastrowid
            officer_ids.append(off_id)
            conn.execute(
                """
                INSERT INTO attendance_records (
                    officer_id, office_id, status, provider_name, data_source, recorded_at, notes
                ) VALUES (?, ?, ?, 'SimulatedAttendanceProvider', 'SIMULATED', ?, ?)
                """,
                (off_id, office_ids[ocode], astatus, now, note),
            )

        # 5. Services (general guidance — explicitly avoids invented fees/deadlines)
        services_seed = [
            (
                "INCOME_CERT",
                "REV",
                "REV-TAD-01",
                "Income Certificate",
                "Certificates",
                "Official certificate stating household annual income for education, scholarship, or welfare verification.",
                "Eligibility rules vary by state and purpose. Verify current criteria on your state revenue/e-service portal.",
                ["Application form", "Identity proof (e.g., Aadhaar/Voter ID/PAN)", "Address proof (e.g., Ration card/utility bill)", "Income proof or self-declaration as required locally"],
                ["Check your state e-service portal or authorized citizen service centre.", "Complete the application form with accurate family income details.", "Attach required supporting documents and submit.", "Note your acknowledgement/application number to track status.", "Download or collect the verified certificate once approved."],
                "Verify official portal URL and procedure via your state government portal.",
                "Fee amount varies by state and channel — check the official state portal.",
                "Processing timelines vary by state and verification load — confirm officially.",
                "Common delay causes: mismatched address/name records, missing income proof, or pending field verification.",
                ["certificates", "welfare_services"],
                ["CASTE_CERT", "RESIDENCE_CERT"],
            ),
            (
                "CASTE_CERT",
                "REV",
                "REV-TAD-01",
                "Caste / Community Certificate",
                "Certificates",
                "Certificate confirming community category for eligible reservations, admissions, or welfare benefits.",
                "Requires verification per state rules and family lineage documentation. Confirm official eligibility locally.",
                ["Application form", "Identity proof", "Address proof", "Existing family/relative caste proof if applicable", "School/birth record where requested"],
                ["Obtain the official application form online or at the authorized service centre.", "Submit with identity, address, and community supporting documents.", "Undergo revenue verification if required.", "Track using the acknowledgement number.", "Receive the signed digital/physical certificate upon approval."],
                "Verify official portal URL via your state revenue department website.",
                "Fee amount varies by state — confirm on the official portal.",
                "Processing time varies depending on verification requirements.",
                "Delays often occur when lineage proofs or spelling across documents differ.",
                ["certificates", "welfare_services"],
                ["INCOME_CERT", "RESIDENCE_CERT"],
            ),
            (
                "RESIDENCE_CERT",
                "REV",
                "REV-TAD-01",
                "Residence / Domicile Certificate",
                "Certificates",
                "Proof of continuous residence in a locality or state for education, employment, or public schemes.",
                "Residence duration criteria depend on state government rules. Verify officially before applying.",
                ["Application form", "Identity proof", "Address proofs showing residence period (utility bill/rental/ration card)", "School/employment proof if requested"],
                ["Check state residence duration requirements on the official portal.", "Fill the application form and attach address history proofs.", "Submit at the authorized centre or online portal.", "Complete field verification if initiated.", "Collect or download the approved certificate."],
                "Verify on your state government e-service portal.",
                "Fees vary by state — check the official schedule.",
                "Timelines vary by state and verification workflow.",
                "Missing multi-year address proof is a common reason for hold/rejection.",
                ["certificates", "moving_residence"],
                ["INCOME_CERT", "RATION_CARD"],
            ),
            (
                "BIRTH_CERT",
                "MUN",
                "MUN-CIV-01",
                "Birth Certificate & Correction",
                "Civic Records",
                "Registration of a birth or correction of factual errors in an existing birth record.",
                "Procedures differ for timely vs. delayed registration under civil registration rules. Confirm with your local registrar.",
                ["Hospital/institutional birth summary (or prescribed declaration)", "Parents' identity proofs", "Existing certificate if requesting a correction", "Supporting school/affidavit document if required for correction"],
                ["Confirm the jurisdiction of the municipal/panchayat registrar.", "Submit the application with hospital or supporting records.", "For corrections, provide documentary proof of the accurate entry.", "Keep the acknowledgement slip to track review status.", "Download or collect the updated certificate once verified."],
                "Check your local municipal corporation or civil registration portal.",
                "Fees differ for timely vs. delayed entries — check officially.",
                "Timelines vary by municipality and approval stage.",
                "Delayed registrations or major name changes often require additional verification.",
                ["certificates", "correcting_records"],
                ["RESIDENCE_CERT"],
            ),
            (
                "RATION_CARD",
                "CSO",
                "CSO-WEL-01",
                "Ration Card / Family Member Update",
                "Welfare & Supplies",
                "New household ration card guidance, address transfer, or addition/removal of family members.",
                "Eligibility criteria are set by state civil supplies departments. Check official guidelines before submitting.",
                ["Identity proofs of household members", "Current address proof", "Existing ration card (for updates/transfers)", "Birth/marriage/transfer proof if modifying members"],
                ["Verify current enrollment status on your state civil supplies portal.", "Prepare household member ID and address documents.", "Submit a new card or modification request through the authorized channel.", "Complete verification if required.", "Track status with your reference number."],
                "Confirm via your state civil supplies / public distribution portal.",
                "Check official state fee schedule (often nominal/free depending on state).",
                "Approval timelines depend on verification cycles.",
                "Duplicate entries or mismatched Aadhaar/address records frequently delay approvals.",
                ["welfare_services", "moving_residence", "correcting_records"],
                ["INCOME_CERT", "RESIDENCE_CERT"],
            ),
            (
                "TRADE_LICENSE",
                "MUN",
                "MUN-CIV-01",
                "Trade License Guidance",
                "Business",
                "General guidance on municipal trade registration requirements for starting a local business.",
                "Categories, zoning rules, and required NOCs vary strictly by municipality and business type.",
                ["Applicant identity & address proof", "Premises ownership or rental agreement", "Business activity description", "Any sector-specific safety/health approvals if applicable"],
                ["Confirm municipal jurisdiction and business category rules.", "Prepare premises and identity documents.", "Apply via the official municipal online portal or desk.", "Complete any scheduled inspection or compliance step.", "Download the approved license and track renewal rules."],
                "Verify requirements on your city/municipal corporation portal.",
                "Fees vary by business type and municipality — verify officially.",
                "Timelines depend on inspection requirements.",
                "Missing premises consent or unclear business category often stalls applications.",
                ["starting_business"],
                ["RESIDENCE_CERT"],
            ),
            (
                "GRIEVANCE_ESCALATION",
                "RTG",
                None,
                "Citizen Grievance & Delay Guidance",
                "Accountability",
                "Guidance on documenting service delays, officer unavailability, and tracking grievance responses fairly.",
                "Open to any citizen seeking information on a delayed service or submitting a factual report.",
                ["Acknowledgement/application number (if applicable)", "Office name and visit date", "Factual description of the issue", "Optional supporting evidence (avoiding bystanders/sensitive IDs)"],
                ["Save your original application acknowledgement or token.", "Record the date, office, and issue factually.", "Submit a grievance through an official portal or JanDrishti Trust (demo).", "Track status updates and review any officer explanation.", "Provide feedback once the case is resolved."],
                "Use official state grievance portals for legally binding submissions.",
                "Grievance submissions are generally free — confirm officially.",
                "Response windows depend on official departmental rules.",
                "Unverified or incomplete details may require clarification before resolution.",
                ["registering_complaint", "correcting_records"],
                ["INCOME_CERT", "CASTE_CERT", "RATION_CARD"],
            ),
        ]
        service_ids: dict[str, int] = {}
        for row in services_seed:
            (
                code, dcode, ocode, name, cat, desc, elig, docs, steps,
                portal, fees, timeline, delay, life_events, related,
            ) = row
            cur = conn.execute(
                """
                INSERT INTO services (
                    code, department_id, office_id, name, category, description,
                    eligibility_notes, required_documents_json, steps_json,
                    official_portal_note, fees_note, timeline_note, delay_risk_note,
                    is_verified, data_source, life_events_json, related_service_codes_json, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'GENERAL_GUIDANCE', ?, ?, ?)
                """,
                (
                    code, dept_ids[dcode], office_ids[ocode] if ocode else None,
                    name, cat, desc, elig, json.dumps(docs), json.dumps(steps),
                    portal, fees, timeline, delay, json.dumps(life_events),
                    json.dumps(related), now,
                ),
            )
            service_ids[code] = cur.lastrowid

        # 6. Service Availability & Queues (SIMULATED)
        avail_seed = [
            ("REV-TAD-01", "INCOME_CERT", "available", 2, 11, 28, "INC-042"),
            ("REV-TAD-01", "CASTE_CERT", "delayed", 1, 18, 45, "CST-019"),
            ("REV-TAD-01", "RESIDENCE_CERT", "available", 1, 6, 15, "RES-012"),
            ("MUN-CIV-01", "BIRTH_CERT", "available", 2, 8, 18, "BRT-027"),
            ("MUN-CIV-01", "TRADE_LICENSE", "delayed", 1, 14, 40, "TRD-008"),
            ("CSO-WEL-01", "RATION_CARD", "available", 2, 16, 35, "RAT-061"),
            ("REV-RUR-02", "INCOME_CERT", "unknown", None, None, None, None),
        ]
        for ocode, scode, st, counters, qlen, wait, token in avail_seed:
            conn.execute(
                """
                INSERT INTO service_availability (
                    office_id, service_id, status, counter_count, queue_length,
                    est_wait_minutes, current_token, data_source, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 'SIMULATED', ?)
                """,
                (office_ids[ocode], service_ids[scode], st, counters, qlen, wait, token, now),
            )

        # 7. Active Service Disruption Alert
        conn.execute(
            """
            INSERT INTO service_disruptions (
                office_id, service_id, title, description, severity, status,
                data_source, created_by_user_id, created_at
            ) VALUES (?, ?, ?, ?, 'warning', 'active', 'SIMULATED', ?, ?)
            """,
            (
                office_ids["REV-TAD-01"],
                service_ids["CASTE_CERT"],
                "Intermittent Document Scanner Delay (Simulated Alert)",
                "Counter A2 is experiencing slower verification uploads during this demo period. Citizens may check back before visiting.",
                user_ids["admin"],
                _iso_days_ago(0, 2),
            ),
        )

        # 8. Seed Cases (mix of verified, explained_authorized, and unverified)
        cases_seed = [
            (
                "JD-2026-1001",
                "REV-TAD-01",
                officer_ids[0],
                "INCOME_CERT",
                "Officer unavailability reported at Counter A1",
                "Visited Counter A1 during listed hours for income certificate inquiry; counter was briefly unattended (Simulated demo case).",
                "Resolved",
                "verified_issue",
                1,
                "Admin verified temporary unscheduled gap and assigned backup desk coverage (Demo outcome).",
                _iso_days_ago(5),
                _iso_days_ago(5, -2),
                _iso_days_ago(3),
                17.3852, 78.4869, 25.0, 29.0, "inside_geofence",
            ),
            (
                "JD-2026-1002",
                "REV-TAD-01",
                officer_ids[0],
                "CASTE_CERT",
                "Counter desk closed during afternoon visit",
                "Citizen arrived for caste certificate verification; desk indicated officer was away (Simulated demo case).",
                "Officer Response Received",
                "explained_authorized",
                0,
                None,
                _iso_days_ago(2),
                _iso_days_ago(2, -1),
                None,
                17.3851, 78.4865, 32.0, 24.0, "inside_geofence",
            ),
            (
                "JD-2026-1003",
                "MUN-CIV-01",
                officer_ids[3],
                "TRADE_LICENSE",
                "Queue delay beyond posted counter status",
                "Trade license inquiry waited over 40 minutes while officer attended department meeting (Simulated demo case).",
                "Under Review",
                "unverified",
                0,
                None,
                _iso_days_ago(1),
                _iso_days_ago(1, -3),
                None,
                17.4130, 78.4480, 48.0, 49.0, "inside_geofence",
            ),
            (
                "JD-2026-1004",
                "CSO-WEL-01",
                officer_ids[4],
                "RATION_CARD",
                "Clarification needed on alternate counter",
                "Citizen submitted report awaiting verification of leave signage (Simulated demo case).",
                "Submitted",
                "unverified",
                0,
                None,
                _iso_days_ago(0, 5),
                None,
                None,
                17.4450, 78.5010, 120.0, 616.0, "outside_geofence",
            ),
        ]
        for row in cases_seed:
            (
                cid, ocode, off_id, scode, title, desc, st, outcome,
                verified_score, res_exp, created_at, ack_at, res_at,
                lat, lng, acc, dist, geo_st,
            ) = row
            flags = ["low_gps_accuracy"] if acc > 100 else []
            if geo_st == "outside_geofence":
                flags.append("outside_office_geofence")
            cur = conn.execute(
                """
                INSERT INTO complaints (
                    case_id, citizen_user_id, citizen_alias, office_id, officer_id, service_id,
                    category, title, description, status, priority, assigned_reviewer_id,
                    latitude, longitude, gps_accuracy_m, distance_from_office_m, geofence_status,
                    integrity_flags_json, consent_given, is_verified_for_score, verification_outcome,
                    resolution_explanation, data_source, retention_expires_at,
                    created_at, updated_at, acknowledged_at, resolved_at
                ) VALUES (?, ?, 'Demo Citizen', ?, ?, ?, 'officer_availability', ?, ?, ?, 'normal', ?,
                          ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 'SIMULATED', ?, ?, ?, ?, ?)
                """,
                (
                    cid, user_ids["citizen"], office_ids[ocode], off_id, service_ids[scode],
                    title, desc, st, user_ids["admin"],
                    lat, lng, acc, dist, geo_st, json.dumps(flags),
                    verified_score, outcome, res_exp, _iso_days_ahead(90),
                    created_at, res_at or ack_at or created_at, ack_at, res_at,
                ),
            )
            db_cid = cur.lastrowid
            append_complaint_event(
                conn, db_cid, user_ids["citizen"], "citizen", "case_submitted",
                None, "Submitted", "Citizen submitted report (simulated seed case).", created_at
            )
            if ack_at:
                append_complaint_event(
                    conn, db_cid, user_ids["admin"], "admin", "case_acknowledged",
                    "Submitted", "Acknowledged", "Case acknowledged for fair verification review.", ack_at
                )
            if cid == "JD-2026-1002":
                conn.execute(
                    """
                    INSERT INTO officer_responses (
                        complaint_id, officer_id, submitted_by_user_id,
                        reason_category, explanation, created_at
                    ) VALUES (?, ?, ?, 'authorized_field_duty', ?, ?)
                    """,
                    (
                        db_cid,
                        officer_ids[0],
                        user_ids["officer"],
                        "Attending scheduled field verification visit in Ward 4 (Simulated officer explanation).",
                        _iso_days_ago(1, 12),
                    ),
                )
                append_complaint_event(
                    conn, db_cid, user_ids["officer"], "officer", "officer_response_submitted",
                    "Acknowledged", "Officer Response Received",
                    "Officer submitted authorized field duty explanation.",
                    _iso_days_ago(1, 12),
                )
            if res_at:
                append_complaint_event(
                    conn, db_cid, user_ids["admin"], "admin", "case_resolved",
                    "Verification in Progress", "Resolved", res_exp, res_at
                )

        # 9. Feedback, Surveys, Notifications, Audit Log
        conn.execute(
            """
            INSERT INTO citizen_feedback (
                user_id, office_id, service_id, rating, category, comment, moderation_status, created_at
            ) VALUES (?, ?, ?, 4, 'service_experience', ?, 'visible', ?)
            """,
            (
                user_ids["citizen"], office_ids["REV-TAD-01"], service_ids["INCOME_CERT"],
                "Checklist helped me carry all required documents on my first visit (Simulated demo feedback).",
                _iso_days_ago(3),
            ),
        )
        conn.execute(
            """
            INSERT INTO surveys (title, description, options_json, is_active, created_at)
            VALUES (?, ?, ?, 1, ?)
            """,
            (
                "Which service improvement helps you most before visiting an office?",
                "Quick anonymous demo poll to guide JanDrishti priorities.",
                json.dumps([
                    "Accurate document checklist",
                    "Live officer availability status",
                    "Estimated queue wait time",
                    "Voice guidance in Telugu/Hindi",
                ]),
                now,
            ),
        )
        conn.execute(
            """
            INSERT INTO notifications (
                user_id, target_role, title, message, category, related_case_id, is_read, channel, created_at
            ) VALUES (?, 'citizen', ?, ?, 'case_update', 'JD-2026-1002', 0, 'in_app', ?)
            """,
            (
                user_ids["citizen"],
                "Officer explanation received",
                "Case JD-2026-1002 received an officer response and awaits final administrative review.",
                _iso_days_ago(1, 12),
            ),
        )
        conn.execute(
            """
            INSERT INTO notifications (
                user_id, target_role, title, message, category, related_case_id, is_read, channel, created_at
            ) VALUES (?, 'citizen', ?, ?, 'disruption', NULL, 0, 'in_app', ?)
            """,
            (
                user_ids["citizen"],
                "Simulated Service Disruption Notice",
                "Mandal Revenue Office — Central Zone reports a simulated scanner delay at Counter A2.",
                _iso_days_ago(0, 2),
            ),
        )
        write_audit_log(
            conn,
            user_ids["admin"],
            "system",
            "database_seeded",
            "system",
            "init",
            {"mode": "SIMULATED_DEMO", "note": "Initial demo records created."},
        )
