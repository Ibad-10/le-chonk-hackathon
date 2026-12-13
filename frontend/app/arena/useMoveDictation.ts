import { useEffect, useRef, useState } from "react";

type Recognition = {
  interimResults: boolean;
  onresult: ((event: { results: SpeechRecognitionResultList }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  onspeechend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

type SpeechWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

type DictationSession = {
  recognition: Recognition;
  stopRequested: boolean;
  onStopped?: () => void;
  deadline?: ReturnType<typeof setTimeout>;
};

const STOP_TIMEOUT_MS = 1500;

function recognitionAPI() {
  const browser = window as SpeechWindow;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

function requestStop(session: DictationSession) {
  if (session.stopRequested) return;
  session.stopRequested = true;
  session.recognition.stop();
}

export function useMoveDictation() {
  const active = useRef<DictationSession | null>(null);
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [error, setError] = useState("");

  function cancel() {
    const session = active.current;
    active.current = null;
    if (session) {
      clearTimeout(session.deadline);
      session.recognition.abort();
    }
    setListening(false);
    setFinalizing(false);
    setError("");
  }

  function finish(session: DictationSession) {
    if (active.current !== session) return;
    active.current = null;
    clearTimeout(session.deadline);
    setListening(false);
    setFinalizing(false);
    session.onStopped?.();
  }

  function stopForSubmit(onStopped: () => void) {
    const session = active.current;
    if (!session) return false;
    if (session.onStopped) return true;
    setFinalizing(true);
    session.onStopped = onStopped;
    session.deadline = setTimeout(() => finish(session), STOP_TIMEOUT_MS);
    requestStop(session);
    return true;
  }

  useEffect(() => {
    setSupported(Boolean(recognitionAPI()));
    return cancel;
  }, []);

  function toggle(onText: (text: string) => void) {
    if (active.current) {
      requestStop(active.current);
      return;
    }

    const Recognition = recognitionAPI();
    if (!Recognition) return;
    setError("");
    try {
      const recognition = new Recognition();
      const session = { recognition, stopRequested: false };
      active.current = session;
      recognition.interimResults = true;
      recognition.onresult = ({ results }) => {
        if (active.current !== session) return;
        onText(Array.from(results, (result) => result[0].transcript.trim()).join(" ").trim());
      };
      recognition.onspeechend = () => {
        if (active.current === session) requestStop(session);
      };
      recognition.onend = () => finish(session);
      recognition.onerror = ({ error }) => {
        if (active.current !== session) return;
        if (error === "not-allowed" || error === "service-not-allowed") setError("Microphone permission denied.");
        else if (error === "no-speech") setError("No speech heard. Try again.");
        else if (error !== "aborted") setError("Dictation unavailable. You can still type.");
        finish(session);
      };
      recognition.start();
      setListening(true);
    } catch {
      active.current = null;
      setListening(false);
      setError("Dictation unavailable. You can still type.");
    }
  }

  return { supported, listening, finalizing, error, toggle, cancel, stopForSubmit };
}
