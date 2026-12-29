"""Persistent in-process Piper Telugu TTS engine (preserved optimization)."""

import io
import threading
import time
import wave

from piper_tts import PiperVoice

from app.core.config import TELUGU_CONFIG, TELUGU_MODEL

_PIPER_VOICE: PiperVoice | None = None
_PIPER_LOAD_MS: float | None = None
_LOAD_LOCK = threading.Lock()
_SYNTH_LOCK = threading.Lock()


def is_telugu_tts_available() -> bool:
    return all(
        path.is_file() and path.stat().st_size > 0
        for path in (TELUGU_MODEL, TELUGU_CONFIG)
    )


def is_telugu_tts_loaded() -> bool:
    return _PIPER_VOICE is not None


def get_piper_voice() -> tuple[PiperVoice, float]:
    """Return the cached PiperVoice instance and load duration in ms (0 if warm)."""
    global _PIPER_VOICE, _PIPER_LOAD_MS

    if _PIPER_VOICE is not None:
        return _PIPER_VOICE, 0.0

    with _LOAD_LOCK:
        if _PIPER_VOICE is not None:
            return _PIPER_VOICE, 0.0

        if not is_telugu_tts_available():
            raise FileNotFoundError("Telugu Piper voice model or config file is missing.")

        t0 = time.perf_counter()
        voice = PiperVoice.load(
            TELUGU_MODEL,
            config_path=TELUGU_CONFIG,
            use_cuda=False,
        )
        load_ms = (time.perf_counter() - t0) * 1000.0
        _PIPER_VOICE = voice
        _PIPER_LOAD_MS = load_ms
        print(f"[TTS] Loaded Piper Telugu voice in-process in {load_ms:.0f} ms")
        return voice, load_ms


def preload_telugu_voice() -> None:
    if is_telugu_tts_available():
        try:
            get_piper_voice()
        except Exception as error:
            print(f"[TTS] Startup preload failed (will retry on request): {error}")


def synthesize_telugu_wav(text: str) -> dict:
    """Synthesize Telugu speech in memory without subprocess spawning or temp disk I/O."""
    t0 = time.perf_counter()
    voice, load_ms = get_piper_voice()

    wav_buffer = io.BytesIO()
    synth_t0 = time.perf_counter()
    with _SYNTH_LOCK:
        with wave.open(wav_buffer, "wb") as wav_file:
            voice.synthesize_wav(text, wav_file)
    synth_ms = (time.perf_counter() - synth_t0) * 1000.0

    wav_bytes = wav_buffer.getvalue()
    if len(wav_bytes) <= 44:
        raise RuntimeError("Piper did not generate valid audio frames.")

    with wave.open(io.BytesIO(wav_bytes), "rb") as wf:
        frames = wf.getnframes()
        rate = wf.getframerate()
        if frames <= 0 or rate <= 0:
            raise RuntimeError("Generated WAV buffer contains no audio frames.")
        audio_duration_ms = (frames / rate) * 1000.0

    total_ms = (time.perf_counter() - t0) * 1000.0
    print(
        f"[TTS] chars={len(text)} load_ms={load_ms:.0f} "
        f"synth_ms={synth_ms:.0f} total_ms={total_ms:.0f} "
        f"audio_s={audio_duration_ms / 1000.0:.2f} bytes={len(wav_bytes)}"
    )
    return {
        "wav_bytes": wav_bytes,
        "load_ms": load_ms,
        "synth_ms": synth_ms,
        "total_ms": total_ms,
        "audio_duration_ms": audio_duration_ms,
    }
