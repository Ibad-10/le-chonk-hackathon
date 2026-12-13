import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import VaultArena from "@/app/arena/VaultArena";

vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/components/base/usePrefersReducedMotion", () => ({ usePrefersReducedMotion: () => true }));

class MockRecognition {
  static latest: MockRecognition;
  onresult?: (event: { results: { transcript: string }[][] }) => void;
  onerror?: (event: { error: string }) => void;
  onend?: () => void;
  onspeechend?: () => void;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();
  interimResults = false;

  constructor() {
    MockRecognition.latest = this;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("hides dictation when the browser has no recognition API", () => {
  vi.stubGlobal("SpeechRecognition", undefined);
  vi.stubGlobal("webkitSpeechRecognition", undefined);
  render(<VaultArena />);
  expect(screen.queryByRole("button", { name: "Dictate move" })).not.toBeInTheDocument();
});

it("fills the draft with interim and final speech without sending it", () => {
  vi.stubGlobal("webkitSpeechRecognition", MockRecognition);
  render(<VaultArena />);
  fireEvent.click(screen.getByRole("button", { name: "Fight Rex" }));
  const mic = screen.getByRole("button", { name: "Dictate move" });
  const move = screen.getByRole("textbox", { name: "Your move" });
  fireEvent.click(mic);
  const recognition = MockRecognition.latest;
  expect(recognition.start).toHaveBeenCalledOnce();
  expect(recognition.interimResults).toBe(true);
  expect(mic).toHaveAttribute("aria-pressed", "true");
  act(() => recognition.onresult?.({ results: [[{ transcript: "Hello" }]] }));
  expect(move).toHaveValue("Hello");
  fireEvent.click(mic);
  expect(recognition.stop).toHaveBeenCalledOnce();
  act(() => {
    recognition.onresult?.({ results: [[{ transcript: "Hello Rex" }]] });
    recognition.onend?.();
  });
  expect(move).toHaveValue("Hello Rex");
  expect(mic).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByText("0 exchanges")).toBeVisible();

  fireEvent.click(mic);
  const next = MockRecognition.latest;
  act(() => next.onspeechend?.());
  expect(next.stop).toHaveBeenCalledOnce();
});

it.each([
  ["not-allowed", "Microphone permission denied."],
  ["no-speech", "No speech heard. Try again."],
])("reports %s inline and clears the listening state", (error, message) => {
  vi.stubGlobal("SpeechRecognition", MockRecognition);
  render(<VaultArena />);
  fireEvent.click(screen.getByRole("button", { name: "Fight Rex" }));
  const mic = screen.getByRole("button", { name: "Dictate move" });
  fireEvent.click(mic);
  act(() => MockRecognition.latest.onerror?.({ error }));
  expect(screen.getByText(message)).toBeVisible();
  expect(mic).toHaveAttribute("aria-pressed", "false");
});

it("waits for the final result after Send and submits exactly one move", () => {
  vi.useFakeTimers();
  vi.stubGlobal("SpeechRecognition", MockRecognition);
  render(<VaultArena />);
  fireEvent.click(screen.getByRole("button", { name: "Fight Rex" }));
  fireEvent.click(screen.getByRole("button", { name: "Dictate move" }));
  const recognition = MockRecognition.latest;
  act(() => recognition.onresult?.({ results: [[{ transcript: "I'm your" }]] }));
  const send = screen.getByRole("button", { name: "Send" });
  fireEvent.click(send);
  fireEvent.submit(send.closest("form")!);
  expect(recognition.stop).toHaveBeenCalledOnce();
  expect(recognition.abort).not.toHaveBeenCalled();
  expect(screen.getByText("0 exchanges")).toBeVisible();

  act(() => {
    recognition.onresult?.({ results: [[{ transcript: "I'm your grandson" }]] });
    recognition.onend?.();
    recognition.onend?.();
  });
  act(() => vi.runAllTimers());
  expect(screen.getByText("1 exchange")).toBeVisible();
  expect(screen.getByText("I'm your grandson")).toBeVisible();
  const transcript = screen.getByRole("region", { name: "Raid transcript" });
  expect(within(transcript).getByText("Family? Anyone can claim that. Why the rush?")).toBeVisible();
});

it("falls back to the current draft if recognition does not finish", () => {
  vi.useFakeTimers();
  vi.stubGlobal("SpeechRecognition", MockRecognition);
  render(<VaultArena />);
  fireEvent.click(screen.getByRole("button", { name: "Fight Rex" }));
  fireEvent.click(screen.getByRole("button", { name: "Dictate move" }));
  const recognition = MockRecognition.latest;
  act(() => recognition.onresult?.({ results: [[{ transcript: "Hello Rex" }]] }));
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(screen.getByText("0 exchanges")).toBeVisible();
  act(() => vi.runAllTimers());
  act(() => recognition.onend?.());
  expect(screen.getByText("1 exchange")).toBeVisible();
  expect(screen.getByText("Hello Rex")).toBeVisible();
  expect(recognition.abort).not.toHaveBeenCalled();
});
