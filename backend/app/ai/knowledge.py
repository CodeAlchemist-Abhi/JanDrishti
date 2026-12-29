"""Extensible SQLite-backed government service knowledge base and life-event mapper."""

import json
import sqlite3
from typing import Any

LIFE_EVENTS = [
    {
        "id": "certificates",
        "title": "Applying for Certificates",
        "description": "Income, caste, residence, or birth certificate preparation.",
    },
    {
        "id": "moving_residence",
        "title": "Moving to a New Residence",
        "description": "Address updates, domicile proof, and ration card transfers.",
    },
    {
        "id": "starting_business",
        "title": "Starting a Business",
        "description": "Local trade registration and premises documentation guidance.",
    },
    {
        "id": "welfare_services",
        "title": "Seeking Welfare Services",
        "description": "Eligibility checks and required family/income records.",
    },
    {
        "id": "correcting_records",
        "title": "Correcting Personal Records",
        "description": "Name, date, or household member corrections with supporting proof.",
    },
    {
        "id": "registering_complaint",
        "title": "Registering a Complaint or Delay",
        "description": "Documenting service delays or officer unavailability fairly.",
    },
]

SERVICE_KEYWORDS = {
    "INCOME_CERT": ["income", "salary", "scholarship", "ఆదాయ", "आय", "earning"],
    "CASTE_CERT": ["caste", "community", "reservation", "కుల", "జాతి", "जाति"],
    "RESIDENCE_CERT": ["residence", "domicile", "address proof", "నివాస", "निवास"],
    "BIRTH_CERT": ["birth", "newborn", "hospital certificate", "జనన", "जन्म"],
    "RATION_CARD": ["ration", "food", "pds", "family card", "రేషన్", "राशन"],
    "TRADE_LICENSE": ["business", "shop", "trade", "license", "వ్యాపార", "व्यापार"],
    "GRIEVANCE_ESCALATION": ["delay", "reject", "absent", "complaint", "grievance", "ఫిర్యాదు", "शिकायत", "unavailable"],
}


def serialize_service(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "code": row["code"],
        "department_id": row["department_id"],
        "department_name": row["department_name"] if "department_name" in row.keys() else None,
        "office_id": row["office_id"],
        "office_name": row["office_name"] if "office_name" in row.keys() else None,
        "name": row["name"],
        "category": row["category"],
        "description": row["description"],
        "eligibility_notes": row["eligibility_notes"],
        "required_documents": json.loads(row["required_documents_json"] or "[]"),
        "steps": json.loads(row["steps_json"] or "[]"),
        "official_portal_note": row["official_portal_note"],
        "fees_note": row["fees_note"],
        "timeline_note": row["timeline_note"],
        "delay_risk_note": row["delay_risk_note"],
        "is_verified": bool(row["is_verified"]),
        "data_source": row["data_source"],
        "life_events": json.loads(row["life_events_json"] or "[]"),
        "related_service_codes": json.loads(row["related_service_codes_json"] or "[]"),
        "updated_at": row["updated_at"],
    }


def match_services_for_query(conn: sqlite3.Connection, query: str) -> list[dict[str, Any]]:
    q = query.lower()
    rows = conn.execute(
        """
        SELECT s.*, d.name AS department_name, o.name AS office_name
        FROM services s
        JOIN departments d ON d.id = s.department_id
        LEFT JOIN offices o ON o.id = s.office_id
        ORDER BY s.id ASC
        """
    ).fetchall()
    scored: list[tuple[int, dict[str, Any]]] = []
    for row in rows:
        score = 0
        code = row["code"]
        for kw in SERVICE_KEYWORDS.get(code, []):
            if kw in q:
                score += 3
        if row["name"].lower() in q:
            score += 4
        if row["category"].lower() in q:
            score += 2
        if score > 0:
            scored.append((score, serialize_service(row)))

    scored.sort(key=lambda item: item[0], reverse=True)
    return [item[1] for item in scored[:3]]


def build_knowledge_graph(conn: sqlite3.Connection) -> dict[str, Any]:
    depts = conn.execute("SELECT id, code, name FROM departments ORDER BY id ASC").fetchall()
    offices = conn.execute("SELECT id, code, name, department_id FROM offices ORDER BY id ASC").fetchall()
    services = conn.execute(
        "SELECT id, code, name, department_id, office_id, related_service_codes_json FROM services ORDER BY id ASC"
    ).fetchall()

    nodes: list[dict[str, Any]] = []
    edges: list[dict[str, Any]] = []

    for d in depts:
        nodes.append({"id": f"dept:{d['code']}", "type": "department", "label": d["name"]})
    for o in offices:
        nodes.append({"id": f"office:{o['code']}", "type": "office", "label": o["name"]})
        dept = next((d for d in depts if d["id"] == o["department_id"]), None)
        if dept:
            edges.append({"from": f"dept:{dept['code']}", "to": f"office:{o['code']}", "relation": "operates"})
    for s in services:
        nodes.append({"id": f"svc:{s['code']}", "type": "service", "label": s["name"]})
        dept = next((d for d in depts if d["id"] == s["department_id"]), None)
        if dept:
            edges.append({"from": f"dept:{dept['code']}", "to": f"svc:{s['code']}", "relation": "provides"})
        if s["office_id"]:
            off = next((o for o in offices if o["id"] == s["office_id"]), None)
            if off:
                edges.append({"from": f"office:{off['code']}", "to": f"svc:{s['code']}", "relation": "handles"})
        for rel in json.loads(s["related_service_codes_json"] or "[]"):
            edges.append({"from": f"svc:{s['code']}", "to": f"svc:{rel}", "relation": "related_to"})

    return {
        "nodes": nodes,
        "edges": edges,
        "data_source": "GENERAL_GUIDANCE_AND_SIMULATED_OFFICES",
    }
