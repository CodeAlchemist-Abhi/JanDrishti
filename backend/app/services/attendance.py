"""Biometric attendance provider abstraction with clearly labelled simulation."""

from abc import ABC, abstractmethod
from typing import Any

from app.core.config import SIMULATED_ATTENDANCE_DISCLAIMER
from app.database.db import db_session


class AttendanceProvider(ABC):
    @abstractmethod
    def get_office_attendance(self, office_id: int | None = None) -> dict[str, Any]:
        raise NotImplementedError


class SimulatedAttendanceProvider(AttendanceProvider):
    """Demo-only provider reading SQLite simulated records (no biometric hardware)."""

    provider_name = "SimulatedAttendanceProvider"

    def get_office_attendance(self, office_id: int | None = None) -> dict[str, Any]:
        with db_session() as conn:
            if office_id is not None:
                rows = conn.execute(
                    """
                    SELECT o.id AS officer_id, o.full_name, o.designation, o.counter_label,
                           o.attendance_status, o.availability_note, o.service_status,
                           o.data_source, o.attendance_verified, o.last_updated,
                           off.id AS office_id, off.name AS office_name, d.name AS department_name
                    FROM officers o
                    JOIN offices off ON off.id = o.office_id
                    JOIN departments d ON d.id = o.department_id
                    WHERE o.office_id = ?
                    ORDER BY o.id ASC
                    """,
                    (office_id,),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT o.id AS officer_id, o.full_name, o.designation, o.counter_label,
                           o.attendance_status, o.availability_note, o.service_status,
                           o.data_source, o.attendance_verified, o.last_updated,
                           off.id AS office_id, off.name AS office_name, d.name AS department_name
                    FROM officers o
                    JOIN offices off ON off.id = o.office_id
                    JOIN departments d ON d.id = o.department_id
                    ORDER BY off.id ASC, o.id ASC
                    """
                ).fetchall()

        return {
            "provider": self.provider_name,
            "connected_to_government_biometric": False,
            "data_source": "SIMULATED",
            "disclaimer": SIMULATED_ATTENDANCE_DISCLAIMER,
            "records": [dict(r) for r in rows],
        }


attendance_provider = SimulatedAttendanceProvider()
