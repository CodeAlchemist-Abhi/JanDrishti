"""Notification service with in-app storage and external provider stubs."""

import sqlite3
from typing import Any

from app.utils.text import utc_now_iso


def create_notification(
    conn: sqlite3.Connection,
    *,
    title: str,
    message: str,
    category: str,
    user_id: int | None = None,
    target_role: str | None = None,
    related_case_id: str | None = None,
    channel: str = "in_app",
) -> None:
    conn.execute(
        """
        INSERT INTO notifications (
            user_id, target_role, title, message, category,
            related_case_id, is_read, channel, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)
        """,
        (user_id, target_role, title, message, category, related_case_id, channel, utc_now_iso()),
    )


def external_channel_status() -> list[dict[str, Any]]:
    return [
        {"channel": "in_app", "connected": True, "provider": "JanDrishti SQLite"},
        {"channel": "email", "connected": False, "provider": "Not configured (interface ready)"},
        {"channel": "sms", "connected": False, "provider": "Not configured (interface ready)"},
        {"channel": "whatsapp", "connected": False, "provider": "Not configured (interface ready)"},
    ]
