"""Core configuration and environment loading."""

import os
import secrets
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]
ENV_FILE = BACKEND_DIR / ".env"
load_dotenv(dotenv_path=ENV_FILE, override=True)

# Paths
DATA_DIR = BACKEND_DIR / "data"
DB_PATH = Path(os.getenv("JANDRISHTI_DB_PATH") or (DATA_DIR / "jandrishti.db"))
PRIVATE_UPLOAD_DIR = BACKEND_DIR / "private_uploads"
VOICE_DIR = BACKEND_DIR / "voices" / "telugu"
TELUGU_MODEL = VOICE_DIR / "te_IN-venkatesh-medium.onnx"
TELUGU_CONFIG = VOICE_DIR / "te_IN-venkatesh-medium.onnx.json"

DATA_DIR.mkdir(parents=True, exist_ok=True)
PRIVATE_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

# API / AI config (never print or expose secrets)
GEMINI_API_KEY = (os.getenv("GEMINI_API_KEY") or "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()

# Sarvam AI voice config (Telugu STT/TTS primary; Piper remains automatic fallback)
SARVAM_API_KEY = (os.getenv("SARVAM_API_KEY") or "").strip()
SARVAM_API_BASE = (os.getenv("SARVAM_API_BASE") or "https://api.sarvam.ai").rstrip("/")
SARVAM_TTS_MODEL = (os.getenv("SARVAM_TTS_MODEL") or "bulbul:v3").strip()
SARVAM_TTS_SPEAKER = (os.getenv("SARVAM_TTS_SPEAKER") or "shubh").strip()
SARVAM_STT_MODEL = (os.getenv("SARVAM_STT_MODEL") or "saaras:v3").strip()
SARVAM_TIMEOUT_SECONDS = float(os.getenv("SARVAM_TIMEOUT_SECONDS") or "25")
MAX_STT_BYTES = 10 * 1024 * 1024  # 10 MB

# Auth signing key: use env var if configured, otherwise an ephemeralCSPRNG key
AUTH_SECRET_KEY = (os.getenv("AUTH_SECRET_KEY") or "").strip() or secrets.token_hex(32)
TOKEN_TTL_SECONDS = int(os.getenv("TOKEN_TTL_SECONDS", str(60 * 60 * 12)))

# TTS limits
MAX_TTS_CHARS = 4000

# File upload security limits
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB
DEFAULT_EVIDENCE_RETENTION_DAYS = 90

# CORS
DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4173",
    "http://127.0.0.1:4173",
]
_extra_origins = [
    origin.strip()
    for origin in (os.getenv("CORS_ORIGINS") or "").split(",")
    if origin.strip()
]
ALLOWED_ORIGINS = list(dict.fromkeys(DEFAULT_CORS_ORIGINS + _extra_origins))

LANGUAGE_LABELS = {
    "en": "English",
    "te": "Telugu (తెలుగు)",
    "hi": "Hindi (हिन्दी)",
}

APP_TITLE = "JanDrishti API"
APP_VERSION = "2.0.0"
APP_DESCRIPTION = (
    "AI-Powered Real-Time Citizen Governance and Accountability Platform "
    "(AGENTRON HACKATHON 2K26 — Track 01, Department 15)"
)

SIMULATED_ATTENDANCE_DISCLAIMER = (
    "SIMULATED DEMO DATA — NOT CONNECTED TO GOVERNMENT BIOMETRIC SYSTEMS."
)
