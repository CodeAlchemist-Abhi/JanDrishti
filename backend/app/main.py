"""JanDrishti modular FastAPI application entrypoint."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import ALLOWED_ORIGINS, APP_DESCRIPTION, APP_TITLE, APP_VERSION
from app.database.db import init_db
from app.database.seed import seed_database
from app.routers import ai, auth, command, connect, health, intelligence, live, trust
from app.services.tts import preload_telugu_voice


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    seed_database()
    preload_telugu_voice()
    yield


app = FastAPI(
    title=APP_TITLE,
    description=APP_DESCRIPTION,
    version=APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=[
        "Server-Timing",
        "X-TTS-Load-Ms",
        "X-TTS-Synth-Ms",
        "X-TTS-Total-Ms",
        "X-TTS-Audio-Duration-Ms",
        "X-TTS-Provider",
        "X-TTS-Model",
        "X-TTS-Fallback-Used",
    ],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(ai.router)
app.include_router(live.router)
app.include_router(trust.router)
app.include_router(intelligence.router)
app.include_router(connect.router)
app.include_router(command.router)
