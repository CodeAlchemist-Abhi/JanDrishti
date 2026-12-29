"""AI endpoints: preserved /api/chat & /api/tts + Copilot, Document, Draft, Life Events, Graph, Agents."""

import json
import re
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.ai.agents import orchestrator
from app.ai.gemini import generate_chat_reply
from app.ai.knowledge import LIFE_EVENTS, build_knowledge_graph, serialize_service
from app.core.config import MAX_STT_BYTES, MAX_TTS_CHARS
from app.database.db import db_session
from app.security.auth import get_optional_user
from app.security.files import ALLOWED_DOCUMENT_TYPES, store_private_file, validate_and_read_upload
from app.security.ratelimit import enforce_rate_limit
from app.services.sarvam import (
    is_sarvam_configured,
    synthesize_telugu_with_sarvam,
    transcribe_audio_with_sarvam,
)
from app.services.tts import is_telugu_tts_available, synthesize_telugu_wav
from app.utils.text import clean_tts_text, utc_now_iso

router = APIRouter(tags=["ai"])


class ChatRequest(BaseModel):
    message: str


class TTSRequest(BaseModel):
    text: str
    language_code: str = Field(default="te-IN", pattern="^(te|te-IN|hi|hi-IN|en|en-IN)$")
    prefer_provider: str | None = Field(default=None, pattern="^(sarvam|piper)$")


class CopilotRequest(BaseModel):
    problem: str = Field(..., min_length=2, max_length=2000)
    language: str | None = Field(default=None, pattern="^(en|te|hi)$")
    situation_context: str | None = Field(default=None, max_length=1000)


class ApplicationDraftRequest(BaseModel):
    draft_type: str = Field(
        default="application_letter",
        pattern="^(application_letter|grievance_letter|supporting_statement|delay_followup)$",
    )
    service_name: str = Field(..., min_length=2, max_length=160)
    citizen_name: str = Field(default="[Your Name]", min_length=2, max_length=120)
    office_name: str = Field(default="Concerned Government Office", max_length=180)
    key_details: str = Field(..., min_length=5, max_length=2000)
    language: str = Field(default="en", pattern="^(en|te|hi)$")
    service_id: int | None = None


@router.post("/api/chat")
def chat(request: ChatRequest):
    return generate_chat_reply(request.message)


@router.post("/api/tts")
def generate_telugu_speech(request: TTSRequest):
    cleaned_text = clean_tts_text(request.text)

    if not cleaned_text or not re.search(
        r"[\w\u0900-\u097F\u0C00-\u0C7F]", cleaned_text
    ):
        raise HTTPException(
            status_code=400,
            detail="Text must contain speakable characters.",
        )

    if len(cleaned_text) > MAX_TTS_CHARS:
        raise HTTPException(
            status_code=400,
            detail=f"Text is too long for speech synthesis (max {MAX_TTS_CHARS} characters).",
        )

    lang_code = request.language_code
    if lang_code in ("te", "hi", "en"):
        lang_code = f"{lang_code}-IN"

    sarvam_ok = is_sarvam_configured()
    piper_ok = is_telugu_tts_available()
    use_sarvam = sarvam_ok and request.prefer_provider != "piper"
    fallback_used = False
    result = None

    if use_sarvam:
        try:
            result = synthesize_telugu_with_sarvam(cleaned_text, language_code=lang_code)
        except Exception as sarvam_error:
            print(f"[TTS] Sarvam failed ({sarvam_error}); attempting Piper fallback.")
            fallback_used = True

    if result is None:
        if lang_code != "te-IN":
            raise HTTPException(
                status_code=503,
                detail="Sarvam TTS is temporarily unavailable for this language.",
            )
        if not piper_ok:
            raise HTTPException(
                status_code=500,
                detail="Neither Sarvam TTS nor local Piper Telugu voice model is available.",
            )
        try:
            result = synthesize_telugu_wav(cleaned_text)
            result["provider"] = "piper"
            result["model"] = "te_IN-venkatesh-medium"
        except FileNotFoundError as error:
            print("TTS model error:", error)
            raise HTTPException(
                status_code=500,
                detail="Piper or Telugu voice model files are missing.",
            )
        except Exception as error:
            print("TTS error:", error)
            raise HTTPException(
                status_code=500,
                detail="Unable to generate Telugu speech.",
            )

    provider = result.get("provider", "piper")
    model = result.get("model", "te_IN-venkatesh-medium")
    return Response(
        content=result["wav_bytes"],
        media_type="audio/wav",
        headers={
            "Content-Disposition": 'inline; filename="jandrishti-telugu.wav"',
            "Cache-Control": "no-store",
            "Server-Timing": (
                f"load;dur={result['load_ms']:.1f}, "
                f"synth;dur={result['synth_ms']:.1f}, "
                f"total;dur={result['total_ms']:.1f}"
            ),
            "X-TTS-Load-Ms": f"{result['load_ms']:.1f}",
            "X-TTS-Synth-Ms": f"{result['synth_ms']:.1f}",
            "X-TTS-Total-Ms": f"{result['total_ms']:.1f}",
            "X-TTS-Audio-Duration-Ms": f"{result['audio_duration_ms']:.1f}",
            "X-TTS-Provider": provider,
            "X-TTS-Model": model,
            "X-TTS-Fallback-Used": "true" if fallback_used else "false",
        },
    )


ALLOWED_STT_EXTENSIONS = {".wav", ".mp3", ".webm", ".ogg", ".m4a", ".aac", ".flac"}


@router.post("/api/stt")
async def transcribe_speech(
    request: Request,
    file: UploadFile = File(...),
    language_code: str = Form(default="te-IN"),
):
    enforce_rate_limit(request, scope="sarvam_stt", max_requests=30, window_seconds=60)
    if not is_sarvam_configured():
        raise HTTPException(
            status_code=503,
            detail="Sarvam Speech-to-Text is not configured on the backend.",
        )

    allowed_langs = {"te-IN", "hi-IN", "en-IN", "unknown"}
    normalized_lang = language_code if language_code in allowed_langs else "te-IN"

    filename = Path(file.filename or "recording.webm").name
    ext = Path(filename).suffix.lower()
    if ext and ext not in ALLOWED_STT_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported audio format for transcription.",
        )

    audio_bytes = await file.read(MAX_STT_BYTES + 1)
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Audio recording is empty.")
    if len(audio_bytes) > MAX_STT_BYTES:
        raise HTTPException(status_code=413, detail="Audio recording exceeds 10 MB limit.")

    try:
        return transcribe_audio_with_sarvam(
            audio_bytes,
            filename=filename,
            content_type=file.content_type or "audio/webm",
            language_code=normalized_lang,
        )
    except Exception as error:
        print(f"[STT] Sarvam transcription failed: {error}")
        raise HTTPException(
            status_code=502,
            detail="Sarvam speech transcription failed. You can retry or use browser speech recognition.",
        )


@router.get("/api/ai/agents")
def list_agents():
    return orchestrator.get_status()


@router.post("/api/ai/copilot")
def run_copilot(payload: CopilotRequest, request: Request):
    enforce_rate_limit(request, scope="ai_copilot", max_requests=25, window_seconds=60)
    return orchestrator.run_service_copilot(
        problem=payload.problem,
        preferred_language=payload.language,
        situation_context=payload.situation_context,
    )


@router.post("/api/ai/documents/analyze")
async def analyze_document(
    request: Request,
    file: UploadFile | None = File(default=None),
    pasted_text: str = Form(default=""),
    language: str = Form(default="en"),
    user: dict | None = Depends(get_optional_user),
):
    enforce_rate_limit(request, scope="ai_doc", max_requests=15, window_seconds=60)
    extracted_text = (pasted_text or "").strip()
    filename = "pasted-document.txt"
    mime_type = "text/plain"
    stored_meta = None

    if file is not None and file.filename:
        content, filename, mime_type, sha256_hash = await validate_and_read_upload(
            file, allowed_map=ALLOWED_DOCUMENT_TYPES
        )
        ext = Path(filename).suffix.lower()
        stored_filename, retention = store_private_file(content, ext)
        with db_session() as conn:
            cur = conn.execute(
                """
                INSERT INTO evidence_files (
                    complaint_id, uploaded_by_user_id, uploader_role, purpose,
                    original_filename, stored_filename, mime_type, size_bytes,
                    sha256_hash, retention_expires_at, created_at
                ) VALUES (NULL, ?, ?, 'document_analysis', ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user["id"] if user else None,
                    user["role"] if user else "citizen",
                    filename,
                    stored_filename,
                    mime_type,
                    len(content),
                    sha256_hash,
                    retention,
                    utc_now_iso(),
                ),
            )
            stored_meta = {
                "file_id": cur.lastrowid,
                "sha256": sha256_hash,
                "size_bytes": len(content),
                "retention_expires_at": retention,
                "private": True,
            }
        if mime_type == "text/plain" and not extracted_text:
            extracted_text = content.decode("utf-8", errors="replace")

    if not extracted_text and file is None:
        raise HTTPException(
            status_code=400,
            detail="Please upload a supported file (.txt, .pdf, .jpg, .png) or paste document text.",
        )

    result = orchestrator.analyze_document_text(
        extracted_text=extracted_text,
        filename=filename,
        preferred_language=language if language in ("en", "te", "hi") else "en",
        mime_type=mime_type,
    )
    result["stored_file_metadata"] = stored_meta
    return result


@router.post("/api/ai/application-draft")
def create_application_draft(
    payload: ApplicationDraftRequest,
    request: Request,
    user: dict | None = Depends(get_optional_user),
):
    enforce_rate_limit(request, scope="ai_draft", max_requests=20, window_seconds=60)
    result = orchestrator.generate_application_draft(
        draft_type=payload.draft_type,
        service_name=payload.service_name,
        citizen_name=payload.citizen_name,
        office_name=payload.office_name,
        key_details=payload.key_details,
        preferred_language=payload.language,
    )
    with db_session() as conn:
        checklist = [
            "Verify applicant name matches identity documents",
            "Confirm office address and official submission portal",
            "Fill in bracketed placeholders before signing/submitting",
            "Attach copies of all required supporting documents",
        ]
        cur = conn.execute(
            """
            INSERT INTO application_sessions (
                user_id, service_id, language, problem_summary, draft_type,
                draft_content, checklist_json, source, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user["id"] if user else None,
                payload.service_id,
                payload.language,
                payload.key_details[:400],
                payload.draft_type,
                result["draft"],
                json.dumps(checklist),
                result["source"],
                utc_now_iso(),
            ),
        )
        result["session_id"] = cur.lastrowid
        result["checklist"] = checklist
    return result


@router.get("/api/ai/life-events")
def list_life_events():
    with db_session() as conn:
        rows = conn.execute(
            """
            SELECT s.*, d.name AS department_name, o.name AS office_name
            FROM services s
            JOIN departments d ON d.id = s.department_id
            LEFT JOIN offices o ON o.id = s.office_id
            ORDER BY s.id ASC
            """
        ).fetchall()
    services = [serialize_service(r) for r in rows]
    enriched = []
    for ev in LIFE_EVENTS:
        ev_services = [s for s in services if ev["id"] in s["life_events"]]
        enriched.append({**ev, "suggested_services": ev_services})
    return {
        "disclaimer": "Eligibility and requirements vary by state — always verify officially.",
        "life_events": enriched,
    }


@router.get("/api/ai/knowledge-graph")
def get_knowledge_graph():
    with db_session() as conn:
        return build_knowledge_graph(conn)
