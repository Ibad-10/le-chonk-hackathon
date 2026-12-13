import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import CallPanel from "@/components/voice/CallPanel";
const start = vi.hoisted(() => vi.fn());
const stop = vi.hoisted(() => vi.fn());
vi.mock("@/lib/useLiveCall", () => ({ useLiveCall: () => ({ status: "live", mode: "ptt", captions: [], secondsLeft: 50, agentName: "Ava", startRecording: start, stopRecording: stop }) }));
it("holds and releases the focused push-to-talk button with Space", () => {
  render(<CallPanel />);
  const button = screen.getByRole("button", { name: "Hold to talk (Space)" });
  button.focus();
  fireEvent.keyDown(button, { code: "Space" });
  fireEvent.keyDown(button, { code: "Space", repeat: true });
  fireEvent.keyUp(button, { code: "Space" });
  expect(start).toHaveBeenCalledTimes(1);
  expect(stop).toHaveBeenCalledTimes(1);
});
