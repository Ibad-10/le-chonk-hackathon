import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import WantedTranscript from "@/components/wanted/WantedTranscript";

describe("Wanted raid transcript", () => {
  it("keeps every player message and reply readable, including streamed and opening replies", () => {
    render(<WantedTranscript agentName="Ava" messages={[
      { role: "agent", content: "Welcome to the vault.", at: 0 },
      ...Array.from({ length: 7 }, (_, i) => [
        { role: "player" as const, content: `Question ${i + 1}`, at: i },
        { role: "agent" as const, content: `Answer ${i + 1}`, at: i },
      ]).flat(),
    ]} streaming="Another reply is arriving" sending draft="" onDraft={vi.fn()} onSend={vi.fn()} />);
    expect(screen.getByText("Welcome to the vault.")).toBeInTheDocument();
    expect(screen.getByText("Question 1")).toBeInTheDocument();
    expect(screen.getAllByText("Answer 7")[0]).toBeInTheDocument();
    expect(screen.getByText("Another reply is arriving")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Full raid transcript" })).toHaveAttribute("tabindex", "0");
  });

  it("sends through the real callback, but not empty or disabled input", () => {
    const send = vi.fn();
    const props = { agentName: "Ava", messages: [], draft: "Try the latch", onDraft: vi.fn(), onSend: send };
    const { rerender } = render(<WantedTranscript {...props} />);
    fireEvent.click(screen.getByRole("button", { name: /send/i }));
    expect(send).toHaveBeenCalledOnce();
    rerender(<WantedTranscript {...props} draft="  " />);
    fireEvent.submit(screen.getByRole("button", { name: /send/i }).closest("form")!);
    expect(send).toHaveBeenCalledOnce();
    rerender(<WantedTranscript {...props} disabled />);
    expect(screen.getByRole("button", { name: /send/i })).toBeDisabled();
  });

  it("opens the wired voice controls without submitting a chat turn", () => {
    const voice = vi.fn();
    const send = vi.fn();
    render(<WantedTranscript agentName="Ava" messages={[]} draft="Hello" onDraft={vi.fn()} onSend={send} onVoice={voice} />);
    fireEvent.click(screen.getByRole("button", { name: "Open voice call" }));
    expect(voice).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
  });

  it("preserves multiline input before sending", () => {
    render(<WantedTranscript agentName="Ava" messages={[]} draft={"First line\nSecond line"} onDraft={vi.fn()} onSend={vi.fn()} />);
    expect(screen.getByRole("textbox")).toHaveValue("First line\nSecond line");
  });
});
