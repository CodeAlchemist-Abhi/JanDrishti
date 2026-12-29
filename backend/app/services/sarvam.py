"""Sarvam AI Telugu TTS (bulbul:v3) and STT (saaras:v3) client with safe error handling."""

import base64
import io
import re
import time
import wave
from typing import Any

import requests

from app.core.config import (
    SARVAM_API_BASE,
    SARVAM_API_KEY,
    SARVAM_STT_MODEL,
    SARVAM_TIMEOUT_SECONDS,
    SARVAM_TTS_MODEL,
    SARVAM_TTS_SPEAKER,
)

SARVAM_TTS_CHUNK_CHARS = 1200


def is_sarvam_configured() -> bool:
    return bool(SARVAM_API_KEY)


def _split_text_for_tts(text: str, max_chars: int = SARVAM_TTS_CHUNK_CHARS) -> list[str]:
    """Split long text on sentence/whitespace boundaries so each Sarvam TTS call stays within limits."""
    cleaned = text.strip()
    if len(cleaned) <= max_chars:
        return [cleaned]

    sentences = re.split(r"(?<=[.!?।])\s+", cleaned)
    chunks: list[str] = []
    current = ""

    for sentence in sentences:
        if not sentence:
            continue
        if len(sentence) > max_chars:
            # Hard-wrap extra-long sentence on spaces
            words = sentence.split()
            for word in words:
                candidate = f"{current} {word}".strip() if current else word
                if len(candidate) <= max_chars:
                    current = candidate
                else:
                    if current:
                        chunks.append(current)
                    current = word
        else:
            candidate = f"{current} {sentence}".strip() if current else sentence
            if len(candidate) <= max_chars:
                current = candidate
            else:
                if current:
                    chunks.append(current)
                current = sentence

    if current:
        chunks.append(current)
    return chunks or [cleaned[:max_chars]]


def _concat_wav_chunks(wav_chunks: list[bytes]) -> tuple[bytes, float]:
    if len(wav_chunks) == 1:
        with wave.open(io.BytesIO(wav_chunks[0]), "rb") as wf:
            dur_ms = (wf.getnframes() / wf.getframerate()) * 1000.0
        return wav_chunks[0], dur_ms

    out_buf = io.BytesIO()
    params = None
    total_frames = 0
    sample_rate = 22050

    with wave.open(out_buf, "wb") as out_wf:
        for chunk in wav_chunks:
            with wave.open(io.BytesIO(chunk), "rb") as in_wf:
                if params is None:
                    params = in_wf.getparams()
                    sample_rate = in_wf.getframerate()
                    out_wf.setnchannels(in_wf.getnchannels())
                    out_wf.setsampwidth(in_wf.getsampwidth())
                    out_wf.setframerate(sample_rate)
                frames = in_wf.readframes(in_wf.getnframes())
                out_wf.writeframes(frames)
                total_frames += in_wf.getnframes()

    dur_ms = (total_frames / sample_rate) * 1000.0 if sample_rate > 0 else 0.0
    return out_buf.getvalue(), dur_ms


def synthesize_telugu_with_sarvam(
    text: str,
    *,
    language_code: str = "te-IN",
    speaker: str | None = None,
) -> dict[str, Any]:
    """Generate Telugu WAV audio via Sarvam AI REST API (never logs API keys)."""
    if not SARVAM_API_KEY:
        raise RuntimeError("Sarvam API key is not configured.")

    t0 = time.perf_counter()
    chunks = _split_text_for_tts(text)
    wav_chunks: list[bytes] = []
    headers = {
        "api-subscription-key": SARVAM_API_KEY,
        "Content-Type": "application/json",
    }
    url = f"{SARVAM_API_BASE}/text-to-speech"
    chosen_speaker = (speaker or SARVAM_TTS_SPEAKER).strip()

    for chunk in chunks:
        payload = {
            "text": chunk,
            "target_language_code": language_code,
            "model": SARVAM_TTS_MODEL,
            "speaker": chosen_speaker,
            "output_audio_codec": "wav",
            "speech_sample_rate": 22050,
            "pace": 1.0,
        }
        resp = requests.post(
            url,
            json=payload,
            headers=headers,
            timeout=SARVAM_TIMEOUT_SECONDS,
        )
        if resp.status_code != 200:
            raise RuntimeError(f"Sarvam TTS request failed with HTTP {resp.status_code}.")

        data = resp.json()
        audios = data.get("audios") or []
        if not audios:
            raise RuntimeError("Sarvam TTS returned no audio payload.")
        raw_audio = base64.b64decode(audios[0])
        if len(raw_audio) <= 44:
            raise RuntimeError("Sarvam TTS returned empty WAV data.")
        wav_chunks.append(raw_audio)

    wav_bytes, audio_duration_ms = _concat_wav_chunks(wav_chunks)
    total_ms = (time.perf_counter() - t0) * 1000.0
    print(
        f"[TTS] provider=sarvam model={SARVAM_TTS_MODEL} speaker={chosen_speaker} "
        f"chunks={len(chunks)} chars={len(text)} total_ms={total_ms:.0f} "
        f"audio_s={audio_duration_ms / 1000.0:.2f} bytes={len(wav_bytes)}"
    )
    return {
        "wav_bytes": wav_bytes,
        "load_ms": 0.0,
        "synth_ms": total_ms,
        "total_ms": total_ms,
        "audio_duration_ms": audio_duration_ms,
        "provider": "sarvam",
        "model": SARVAM_TTS_MODEL,
        "speaker": chosen_speaker,
    }


def transcribe_audio_with_sarvam(
    audio_bytes: bytes,
    *,
    filename: str = "recording.webm",
    content_type: str = "audio/webm",
    language_code: str = "te-IN",
) -> dict[str, Any]:
    """Transcribe speech via Sarvam AI STT REST API (never logs API keys)."""
    if not SARVAM_API_KEY:
        raise RuntimeError("Sarvam API key is not configured.")
    if not audio_bytes:
        raise ValueError("Audio payload is empty.")

    t0 = time.perf_counter()
    url = f"{SARVAM_API_BASE}/speech-to-text"
    headers = {"api-subscription-key": SARVAM_API_KEY}
    clean_mime = (content_type or "audio/webm").split(";")[0].strip()

    resp = requests.post(
        url,
        headers=headers,
        files={"file": (filename, audio_bytes, clean_mime)},
        data={
            "model": SARVAM_STT_MODEL,
            "language_code": language_code,
        },
        timeout=SARVAM_TIMEOUT_SECONDS,
    )
    total_ms = (time.perf_counter() - t0) * 1000.0

    if resp.status_code != 200:
        raise RuntimeError(f"Sarvam STT request failed with HTTP {resp.status_code}.")

    data = resp.json()
    transcript = (data.get("transcript") or "").strip()
    detected_lang = data.get("language_code") or language_code
    print(
        f"[STT] provider=sarvam model={SARVAM_STT_MODEL} lang={detected_lang} "
        f"bytes={len(audio_bytes)} chars={len(transcript)} total_ms={total_ms:.0f}"
    )
    return {
        "transcript": transcript,
        "language_code": detected_lang,
        "provider": "sarvam",
        "model": SARVAM_STT_MODEL,
        "timing_ms": round(total_ms, 1),
    }
