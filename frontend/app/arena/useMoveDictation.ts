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

function recognitionAPI() {
  const browser = window as SpeechWindow;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

export function useMoveDictation() {
  const active = useRef<Recognition | null>(null);
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");

  function cancel() {
    const recognition = active.current;
    active.current = null;
    recognition?.abort();
    setListening(false);
    setError("");
  }

  useEffect(() => {
    setSupported(Boolean(recognitionAPI()));
    return cancel;
  }, []);

  function toggle(onText: (text: string) => void) {
    if (active.current) {
      active.current.stop();
      return;
    }

    const Recognition = recognitionAPI();
    if (!Recognition) return;
    setError("");
    try {
      const recognition = new Recognition();
      active.current = recognition;
      const finish = () => {
        active.current = null;
        setListening(false);
      };
      recognition.interimResults = true;
      recognition.onresult = ({ results }) => {
        if (active.current !== recognition) return;
        onText(Array.from(results, (result) => result[0].transcript.trim()).join(" ").trim());
      };
      recognition.onspeechend = () => {
        if (active.current === recognition) recognition.stop();
      };
      recognition.onend = () => {
        if (active.current === recognition) finish();
      };
      recognition.onerror = ({ error }) => {
        if (active.current !== recognition) return;
        finish();
        if (error === "not-allowed" || error === "service-not-allowed") setError("Microphone permission denied.");
        else if (error === "no-speech") setError("No speech heard. Try again.");
        else if (error !== "aborted") setError("Dictation unavailable. You can still type.");
      };
      recognition.start();
      setListening(true);
    } catch {
      active.current = null;
      setListening(false);
      setError("Dictation unavailable. You can still type.");
    }
  }

  return { supported, listening, error, toggle, cancel };
}
