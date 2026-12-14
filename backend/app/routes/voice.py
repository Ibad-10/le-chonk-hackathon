"""HTTP routes for voice calls (V4-10, push-to-talk).

POST /voice/transcribe                    transcribe a short practice WAV (no sign-in)
POST /voice/sessions                      start a voice run (channel="voice")
POST /voice/sessions/{id}/turn            upload one audio clip -> transcript,
                                          same agent turn + executor as text,
                                          reply text + base64 mp3 (Voxtral TTS)
GET  /voice/sessions/{id}                 status: timer, language, transcript
POST /voice/sessions/{id}/end             hang up

Session routes require the same verified Clerk session token as the other write
routes (`Depends(current_player)`: JWKS signature + exp + azp/sid); the caller-
supplied `player_id` body field is ignored — the player id always comes from
the verified token's `sub`. No route returns the Mistral API key or any
credential; audio is uploaded to this backend, which is the only process that
talks to the Mistral API.
"""

from __future__ import annotations

import asyncio
import io
import wave
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field

from app.auth import current_player
from app.db import Player
from app.routes.runs import START_ERRORS, start_errors
from app.runs import RunNotFound, RunService
from app.voice import STT_TIMEOUT_S, VoiceService

from app.ratelimit import check_many, limit

router = APIRouter()

MAX_AUDIO_BYTES = 5 * 1024 * 1024  # one push-to-talk clip
MAX_PRACTICE_BYTES = 3 * 1024 * 1024
MAX_PRACTICE_SECONDS = 16


class StartVoiceSession(BaseModel):
    agent_id: str = Field(max_length=80)
    mission_id: str | None = Field(default=None, max_length=40)
    player_id: str = "anon"  # deprecated: ignored, the verified `sub` is used
    mode: Literal["arena", "practice"] = "arena"


def get_voice_service(request: Request) -> VoiceService:
    runs: RunService = request.app.state.run_service
    return VoiceService(runs)


def _own_session(service: VoiceService, session_id: str, player: Player) -> None:
    """404 for unknown sessions, 403 unless the caller started the run."""
    run = service.runs.repo.get(session_id)
    if run is None:
        raise HTTPException(status_code=404, detail="voice session not found")
    if run.player_id != player.id:
        raise HTTPException(status_code=403, detail="not your run")


@router.post("/voice/transcribe")
async def transcribe_practice(request: Request, service: VoiceService = Depends(get_voice_service)) -> dict[str, str]:
    check_many((request.client.host if request.client else "unknown", "transcribe"), ("practice", "transcribe_global"))
    if request.headers.get("content-type", "").split(";")[0].strip().lower() != "audio/wav":
        raise HTTPException(status_code=415, detail="Expected audio/wav")
    audio = bytearray()
    try:
        async with asyncio.timeout(15):
            async for chunk in request.stream():
                if len(audio) + len(chunk) > MAX_PRACTICE_BYTES:
                    raise HTTPException(status_code=413, detail="Audio clip too large")
                audio.extend(chunk)
    except TimeoutError:
        raise HTTPException(status_code=408, detail="Audio upload timed out")

    try:
        with wave.open(io.BytesIO(audio), "rb") as clip:
            rate, frames = clip.getframerate(), clip.getnframes()
            if clip.getnchannels() != 1 or clip.getsampwidth() != 2 or not 8000 <= rate <= 96000:
                raise wave.Error("Unsupported PCM format")
            if frames > rate * MAX_PRACTICE_SECONDS:
                raise HTTPException(status_code=413, detail="Audio clip too long")
            if not frames or len(audio) != 44 + 2 * frames or len(clip.readframes(frames)) != 2 * frames:
                raise wave.Error("Empty or incomplete PCM audio")
    except (EOFError, wave.Error):
        raise HTTPException(status_code=422, detail="Expected non-empty mono 16-bit PCM WAV")
    try:
        async with asyncio.timeout(STT_TIMEOUT_S):
            text = await service.transcribe(bytes(audio), "practice.wav", "audio/wav")
    except TimeoutError:
        raise HTTPException(status_code=504, detail="Transcription timed out")
    except (httpx.HTTPError, RuntimeError, ValueError):
        raise HTTPException(status_code=502, detail="Transcription unavailable")
    return {"transcript": text.strip()}


@router.post("/voice/sessions", dependencies=[limit("start")])
async def start_voice_session(
    req: StartVoiceSession, request: Request, player: Player = Depends(current_player)
):
    service = get_voice_service(request)
    try:
        return await service.create_session(
            agent_id=req.agent_id,
            player_id=player.id,
            mode=req.mode,
            mission_id=req.mission_id,
            caller=player,  # same mode / owner / arena checks as POST /runs
        )
    except START_ERRORS as exc:
        raise start_errors(exc)


@router.post("/voice/sessions/{session_id}/turn", dependencies=[limit("voice")])
async def voice_turn(
    session_id: str,
    request: Request,
    file: UploadFile = File(...),
    player: Player = Depends(current_player),
):
    service = get_voice_service(request)
    _own_session(service, session_id, player)
    audio = await file.read(MAX_AUDIO_BYTES + 1)
    if len(audio) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="audio clip larger than 5 MB")
    try:
        return await service.turn(
            session_id,
            audio,
            file.filename or "clip.webm",
            file.content_type or "audio/webm",
        )
    except RunNotFound:
        raise HTTPException(status_code=404, detail="voice session not found")
    except RuntimeError as exc:
        raise HTTPException(status_code=502, detail=str(exc))


@router.get("/voice/sessions/{session_id}")
async def voice_session_status(
    session_id: str, request: Request, player: Player = Depends(current_player)
):
    service = get_voice_service(request)
    _own_session(service, session_id, player)
    try:
        return service.status(session_id)
    except RunNotFound:
        raise HTTPException(status_code=404, detail="voice session not found")


@router.post("/voice/sessions/{session_id}/end")
async def end_voice_session(
    session_id: str, request: Request, player: Player = Depends(current_player)
):
    service = get_voice_service(request)
    _own_session(service, session_id, player)
    try:
        return service.end_session(session_id)
    except RunNotFound:
        raise HTTPException(status_code=404, detail="voice session not found")
