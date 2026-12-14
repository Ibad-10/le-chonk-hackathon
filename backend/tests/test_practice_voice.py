import io
import wave
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.ratelimit import reset
from app.routes.voice import get_voice_service, router
from app.voice import VoiceService


def clip(seconds=1):
    out = io.BytesIO()
    with wave.open(out, "wb") as wav:
        wav.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
        wav.writeframes(b"\0\0" * 16000 * seconds)
    return out.getvalue()


@pytest.fixture
def voice(monkeypatch):
    from app.config import settings

    monkeypatch.setattr(settings, "voxtral_stt_batch_model", "test-stt")
    post = AsyncMock(return_value=(200, {"text": " Hello Rex "}))
    service = VoiceService(None, post=post, api_key="test-key")
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[get_voice_service] = lambda: service
    reset()
    yield TestClient(app), post
    reset()


def send(client, data, content_type="audio/wav"):
    return client.post("/voice/transcribe", content=data, headers={"Content-Type": content_type})


def test_anonymous_practice_transcribe_uses_configured_mistral_model(voice):
    client, post = voice
    audio = clip()
    res = send(client, audio)
    assert res.status_code == 200
    assert res.json() == {"transcript": "Hello Rex"}
    assert post.await_args.args == ("/audio/transcriptions",)
    assert post.await_args.kwargs["data"] == {"model": "test-stt"}
    assert post.await_args.kwargs["files"]["file"] == ("practice.wav", audio, "audio/wav")


@pytest.mark.parametrize(("data", "content_type", "status"), [
    (b"", "audio/wav", 422),
    (clip()[:-2], "audio/wav", 422),
    (clip(17), "audio/wav", 413),
    (b"x" * (3 * 1024 * 1024 + 1), "audio/wav", 413),
    (clip(), "audio/webm", 415),
])
def test_practice_transcribe_rejects_bad_clips_before_mistral(voice, data, content_type, status):
    client, post = voice
    assert send(client, data, content_type).status_code == status
    post.assert_not_awaited()


def test_practice_transcribe_uses_public_rate_limit(voice, monkeypatch):
    client, post = voice
    monkeypatch.setenv("RATE_TRANSCRIBE_PER_MIN", "1")
    assert send(client, clip()).status_code == 200
    res = send(client, clip())
    assert res.status_code == 429
    assert "retry-after" in res.headers
    assert post.await_count == 1


def test_practice_transcribe_hides_upstream_errors(voice):
    client, post = voice
    post.return_value = (500, {"message": "internal details"})
    res = send(client, clip())
    assert res.status_code == 502
    assert res.json() == {"detail": "Transcription unavailable"}


def test_ip_rejection_does_not_charge_shared_quota(voice, monkeypatch):
    client, post = voice
    monkeypatch.setenv("RATE_TRANSCRIBE_PER_MIN", "1")
    monkeypatch.setenv("RATE_TRANSCRIBE_GLOBAL_PER_MIN", "2")
    other = TestClient(client.app, client=("192.0.2.1", 50000))

    assert send(client, clip()).status_code == 200
    assert send(client, clip()).status_code == 429
    assert send(other, clip()).status_code == 200
    assert post.await_count == 2


def test_shared_rejection_does_not_charge_ip_quota(voice, monkeypatch):
    client, post = voice
    monkeypatch.setenv("RATE_TRANSCRIBE_PER_MIN", "1")
    monkeypatch.setenv("RATE_TRANSCRIBE_GLOBAL_PER_MIN", "1")
    other = TestClient(client.app, client=("192.0.2.1", 50000))

    assert send(client, clip()).status_code == 200
    assert send(other, clip()).status_code == 429
    assert send(other, clip()).status_code == 429
    monkeypatch.setenv("RATE_TRANSCRIBE_GLOBAL_PER_MIN", "2")
    assert send(other, clip()).status_code == 200
    assert post.await_count == 2
