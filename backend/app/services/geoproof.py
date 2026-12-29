"""GeoProof location validation, geofence comparison, and duplicate detection."""

import math
import sqlite3
from datetime import datetime, timedelta, timezone
from typing import Any


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    earth_r = 6_371_000.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = (
        math.sin(dphi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return earth_r * c


def evaluate_geoproof(
    conn: sqlite3.Connection,
    *,
    office_row: sqlite3.Row,
    officer_id: int | None,
    citizen_user_id: int | None,
    latitude: float | None,
    longitude: float | None,
    gps_accuracy_m: float | None,
) -> dict[str, Any]:
    flags: list[str] = []
    distance_m: float | None = None
    geofence_status = "not_provided"

    if latitude is not None and longitude is not None:
        if not (-90.0 <= latitude <= 90.0 and -180.0 <= longitude <= 180.0):
            flags.append("invalid_coordinates")
            geofence_status = "invalid"
        elif office_row["latitude"] is None or office_row["longitude"] is None:
            geofence_status = "office_coordinates_unavailable"
            flags.append("office_coordinates_unavailable")
        else:
            distance_m = round(
                haversine_meters(
                    latitude,
                    longitude,
                    float(office_row["latitude"]),
                    float(office_row["longitude"]),
                ),
                1,
            )
            radius = float(office_row["geofence_radius_m"] or 150)
            if office_row["coordinates_source"] == "SIMULATED":
                flags.append("compared_against_simulated_office_coords")
            if distance_m <= radius:
                geofence_status = "inside_geofence"
            else:
                geofence_status = "outside_geofence"
                flags.append("outside_office_geofence")

        if gps_accuracy_m is not None:
            if gps_accuracy_m > 100.0:
                flags.append("low_gps_accuracy")
            elif gps_accuracy_m < 0:
                flags.append("invalid_gps_accuracy")

    # Duplicate report check (same office + officer + citizen within last 2 hours)
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=2)).replace(microsecond=0).isoformat()
    if citizen_user_id is not None:
        dup = conn.execute(
            """
            SELECT COUNT(*) AS cnt FROM complaints
            WHERE citizen_user_id = ? AND office_id = ?
              AND COALESCE(officer_id, -1) = COALESCE(?, -1)
              AND created_at >= ?
            """,
            (citizen_user_id, office_row["id"], officer_id, cutoff),
        ).fetchone()["cnt"]
        if dup > 0:
            flags.append("possible_duplicate_recent_report")

    return {
        "distance_from_office_m": distance_m,
        "geofence_status": geofence_status,
        "integrity_flags": flags,
        "note": (
            "GPS and photographic evidence are integrity signals only — "
            "they do not prove absence or misconduct without independent verification."
        ),
    }
