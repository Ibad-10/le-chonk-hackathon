import { Blob as NodeBlob } from "node:buffer";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import VaultArena from "@/app/arena/VaultArena";

vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/components/base/usePrefersReducedMotion", () => ({ usePrefersReducedMotion: () => true }));

class Recorder {
  static latest: Recorder;
  state = "inactive";
  mimeType = "audio/webm";
  ondataavailable?: (event: { data: Blob }) => void;
  onstop?: () => void;
  start = vi.fn(() => { this.state = "recording"; });
  stop = vi.fn(() => {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["clip"]) });
    this.onstop?.();
  });

  constructor() {
    Recorder.latest = this;
  }
}

class Decoder {
  decodeAudioData = vi.fn(async () => ({
    getChannelData: () => new Float32Array([0, -0.5, 0.5]),
    sampleRate: 16000,
  }));
  close = vi.fn(async () => {});
}

const upload = vi.fn<typeof fetch>();
const stopTrack = vi.fn();
const getUserMedia = vi.fn(async (): Promise<unknown> => ({ getTracks: () => [{ stop: stopTrack }] }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("MediaRecorder", Recorder);
  vi.stubGlobal("AudioContext", Decoder);
  vi.stubGlobal("Blob", NodeBlob);
  vi.stubGlobal("fetch", upload);
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
  upload.mockResolvedValue(Response.json({ transcript: "I'm your grandson" }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  Reflect.deleteProperty(navigator, "mediaDevices");
});

function fight() {
  render(<VaultArena />);
  fireEvent.click(screen.getByRole("button", { name: "Fight Rex" }));
  return screen.getByRole("button", { name: "Dictate move" });
}

async function record(mic: HTMLElement) {
  await act(async () => { fireEvent.click(mic); });
  expect(mic).toHaveAttribute("aria-pressed", "true");
  expect(Recorder.latest.start).toHaveBeenCalledOnce();
}

it("hides the mic without MediaRecorder or capture support", () => {
  vi.stubGlobal("MediaRecorder", undefined);
  render(<VaultArena />);
  expect(screen.queryByRole("button", { name: "Dictate move" })).not.toBeInTheDocument();
});

it("uploads a WAV and fills the draft without sending", async () => {
  const mic = fight();
  await record(mic);
  fireEvent.click(mic);
  expect(screen.getByText("Transcribing…")).toBeVisible();
  const move = screen.getByRole("textbox", { name: "Your move" });
  await waitFor(() => expect(move).toHaveValue("I'm your grandson"));
  expect(upload).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/\/voice\/transcribe$/), expect.objectContaining({
    method: "POST",
    body: expect.any(Blob),
    headers: { "Content-Type": "audio/wav" },
  }));
  expect(stopTrack).toHaveBeenCalledOnce();
  expect(screen.getByText("0 exchanges")).toBeVisible();
});

it("stops at the recording time cap without submitting", async () => {
  vi.useFakeTimers();
  const mic = fight();
  await record(mic);
  await act(async () => { vi.advanceTimersByTime(15000); });
  expect(Recorder.latest.stop).toHaveBeenCalledOnce();
  expect(screen.getByRole("textbox", { name: "Your move" })).toHaveValue("I'm your grandson");
  expect(screen.getByText("0 exchanges")).toBeVisible();
});

it("waits for the backend after Send during recording and submits exactly once", async () => {
  let resolve!: (res: Response) => void;
  upload.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  const mic = fight();
  await record(mic);
  const send = screen.getByRole("button", { name: "Send" });
  fireEvent.click(send);
  fireEvent.submit(send.closest("form")!);
  expect(Recorder.latest.stop).toHaveBeenCalledOnce();
  expect(screen.getByText("0 exchanges")).toBeVisible();
  await waitFor(() => expect(upload).toHaveBeenCalledOnce());
  await act(async () => resolve(Response.json({ transcript: "I'm your grandson" })));
  const transcript = screen.getByRole("region", { name: "Raid transcript" });
  expect(within(transcript).getByText("I'm your grandson")).toBeVisible();
  expect(within(transcript).getByText("1 exchange")).toBeVisible();
});

it("reports microphone permission denial", async () => {
  getUserMedia.mockRejectedValueOnce(new DOMException("", "NotAllowedError"));
  const mic = fight();
  fireEvent.click(mic);
  expect(await screen.findByText("Microphone permission denied.")).toBeVisible();
  expect(upload).not.toHaveBeenCalled();
});

it("sends a typed draft during the permission prompt and discards the late stream", async () => {
  let grant!: (stream: unknown) => void;
  getUserMedia.mockImplementationOnce(() => new Promise((resolve) => { grant = resolve; }));
  const previousRecorder = Recorder.latest;
  const mic = fight();
  fireEvent.click(mic);
  expect(screen.getByText("Opening microphone…")).toBeVisible();
  fireEvent.change(screen.getByRole("textbox", { name: "Your move" }), { target: { value: "Typed move" } });
  const send = screen.getByRole("button", { name: "Send" });
  expect(send).toBeEnabled();
  fireEvent.click(send);
  const transcript = screen.getByRole("region", { name: "Raid transcript" });
  expect(within(transcript).getByText("Typed move")).toBeVisible();
  await act(async () => grant({ getTracks: () => [{ stop: stopTrack }] }));
  expect(stopTrack).toHaveBeenCalledOnce();
  expect(Recorder.latest).toBe(previousRecorder);
  expect(upload).not.toHaveBeenCalled();
  expect(within(transcript).getByText("1 exchange")).toBeVisible();
});

it("falls back to the current draft on timeout and ignores a late backend reply", async () => {
  vi.useFakeTimers();
  let resolve!: (res: Response) => void;
  upload.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
  const mic = fight();
  fireEvent.change(screen.getByRole("textbox", { name: "Your move" }), { target: { value: "Typed draft" } });
  await record(mic);
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send" })); });
  await act(async () => { vi.advanceTimersByTime(35000); });
  await act(async () => resolve(Response.json({ transcript: "Late transcript" })));
  const transcript = screen.getByRole("region", { name: "Raid transcript" });
  expect(within(transcript).getByText("Typed draft")).toBeVisible();
  expect(within(transcript).getByText("1 exchange")).toBeVisible();
  expect(screen.getByRole("textbox", { name: "Your move" })).toHaveValue("");
  expect(upload.mock.calls[0][1]?.signal?.aborted).toBe(true);
});

it.each([
  ["unreachable backend", new TypeError("network"), "Transcription backend unreachable. You can still type."],
  ["empty transcript", null, "No speech heard. Try again."],
])("reports %s without sending", async (_label, error, message) => {
  if (error) upload.mockRejectedValueOnce(error);
  else upload.mockResolvedValueOnce(Response.json({ transcript: " " }));
  const mic = fight();
  await record(mic);
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(await screen.findByText(message)).toBeVisible();
  expect(screen.getByText("0 exchanges")).toBeVisible();
});
