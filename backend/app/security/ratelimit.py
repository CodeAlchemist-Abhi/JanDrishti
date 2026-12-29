"""Lightweight in-memory sliding-window rate limiter for sensitive endpoints."""

import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

_LOCK = threading.Lock()
_BUCKETS: dict[str, deque[float]] = defaultdict(deque)


def enforce_rate_limit(
    request: Request,
    *,
    scope: str,
    max_requests: int = 30,
    window_seconds: int = 60,
) -> None:
    client_host = request.client.host if request.client else "unknown"
    key = f"{scope}:{client_host}"
    now = time.monotonic()
    cutoff = now - window_seconds

    with _LOCK:
        bucket = _BUCKETS[key]
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= max_requests:
            raise HTTPException(
                status_code=429,
                detail="Too many requests. Please wait a moment and try again.",
            )
        bucket.append(now)
