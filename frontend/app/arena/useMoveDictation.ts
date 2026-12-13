import { useEffect, useRef, useState } from "react";
import { ApiError, transcribePracticeMove } from "@/lib/api";

type Phase = "idle" | "requesting" | "listening" | "transcribing";
type Session = {
  controller: AbortController;
  recorder?: MediaRecorder;
  stream?: MediaStream;
  timer?: ReturnType<typeof setTimeout>;
  submit?: () => void;
};

const CAPTURE_SECONDS = 15;
const UPLOAD_TIMEOUT_MS = 35000;

async function encodeWav(recording: Blob) {
  const context = new AudioContext({ sampleRate: 16000 });
  try {
    const decoded = await context.decodeAudioData(await recording.arrayBuffer());
    const samples = decoded.getChannelData(0).subarray(0, CAPTURE_SECONDS * decoded.sampleRate);
    const bytes = samples.length * 2;
    const wav = new DataView(new ArrayBuffer(44 + bytes));
    wav.setUint32(0, 0x52494646); // RIFF
    wav.setUint32(4, 36 + bytes, true);
    wav.setUint32(8, 0x57415645); // WAVE
    wav.setUint32(12, 0x666d7420); // fmt
    wav.setUint32(16, 16, true);
    wav.setUint16(20, 1, true); // PCM
    wav.setUint16(22, 1, true); // mono
    wav.setUint32(24, decoded.sampleRate, true);
    wav.setUint32(28, decoded.sampleRate * 2, true);
    wav.setUint16(32, 2, true);
    wav.setUint16(34, 16, true);
    wav.setUint32(36, 0x64617461); // data
    wav.setUint32(40, bytes, true);
    samples.forEach((sample, i) => {
      const clamped = Math.max(-1, Math.min(1, sample));
      wav.setInt16(44 + i * 2, clamped * (clamped < 0 ? 32768 : 32767), true);
    });
    return new Blob([wav.buffer], { type: "audio/wav" });
  } finally {
    await context.close();
  }
}

function releaseStream(session: Session) {
  session.stream?.getTracks().forEach((track) => track.stop());
  session.stream = undefined;
}

export function useMoveDictation() {
  const active = useRef<Session | null>(null);
  const [supported, setSupported] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [finalizing, setFinalizing] = useState(false);
  const [error, setError] = useState("");

  function finish(session: Session, message = "") {
    if (active.current !== session) return;
    active.current = null;
    clearTimeout(session.timer);
    releaseStream(session);
    setPhase("idle");
    setFinalizing(false);
    setError(message);
  }

  function cancel() {
    const session = active.current;
    if (session) {
      finish(session);
      session.controller.abort();
      if (session.recorder?.state === "recording") session.recorder.stop();
    } else {
      setError("");
    }
  }

  function beginTranscription(session: Session) {
    clearTimeout(session.timer);
    setPhase("transcribing");
    session.timer = setTimeout(() => {
      if (active.current !== session) return;
      finish(session, "Transcription timed out. You can still type.");
      session.controller.abort();
      session.submit?.();
    }, UPLOAD_TIMEOUT_MS);
  }

  function stop(session: Session) {
    if (session.recorder?.state !== "recording") return;
    beginTranscription(session);
    session.recorder.stop();
  }

  function stopForSubmit(submit: () => void) {
    const session = active.current;
    if (!session?.recorder) return false;
    if (!session.submit) {
      session.submit = submit;
      setFinalizing(true);
      stop(session);
    }
    return true;
  }

  useEffect(() => {
    setSupported(typeof MediaRecorder === "function" && typeof navigator.mediaDevices?.getUserMedia === "function"
      && typeof AudioContext === "function");
    return cancel;
  }, []);

  async function toggle(onText: (text: string) => void) {
    if (active.current) {
      stop(active.current);
      return;
    }
    const session: Session = { controller: new AbortController() };
    active.current = session;
    setError("");
    setPhase("requesting");
    try {
      session.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (active.current !== session) {
        releaseStream(session);
        return;
      }
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(session.stream);
      session.recorder = recorder;
      recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      recorder.onerror = () => finish(session, "Recording failed. You can still type.");
      recorder.onstop = async () => {
        if (active.current !== session) return;
        releaseStream(session);
        beginTranscription(session);
        if (!chunks.length) {
          finish(session, "No speech heard. Try again.");
          return;
        }
        let audio: Blob;
        try {
          audio = await encodeWav(new Blob(chunks, { type: recorder.mimeType }));
        } catch {
          finish(session, "Recording could not be read. You can still type.");
          return;
        }
        if (active.current !== session) return;
        try {
          const text = await transcribePracticeMove(audio, session.controller.signal);
          if (active.current !== session) return;
          if (!text) {
            finish(session, "No speech heard. Try again.");
            return;
          }
          onText(text);
          finish(session);
          session.submit?.();
        } catch (err) {
          finish(session, err instanceof ApiError
            ? "Transcription unavailable. You can still type."
            : "Transcription backend unreachable. You can still type.");
        }
      };
      recorder.start();
      setPhase("listening");
      session.timer = setTimeout(() => stop(session), CAPTURE_SECONDS * 1000);
    } catch (err) {
      finish(session, err instanceof DOMException && err.name === "NotAllowedError"
        ? "Microphone permission denied."
        : "Microphone unavailable. You can still type.");
    }
  }

  return { supported, phase, finalizing, error, toggle, cancel, stopForSubmit };
}
