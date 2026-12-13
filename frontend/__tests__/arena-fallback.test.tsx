import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { Activity } from "react";
import { expect, it, vi } from "vitest";
import VaultArena from "@/app/arena/VaultArena";

vi.mock("next/dynamic", () => ({
  default: () => function FailedCanvas() {
    throw new Error("THREE.WebGLRenderer: Error creating WebGL context.");
  },
}));
vi.mock("@/components/base/usePrefersReducedMotion", () => ({
  usePrefersReducedMotion: () => true,
}));

it("keeps the tutorial playable when the 3D scene throws on startup", () => {
  vi.useFakeTimers();
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const { rerender } = render(<Activity mode="visible"><VaultArena /></Activity>);
    expect(document.body).toHaveClass("arena-active");
    expect(screen.getByText(/3D unavailable/)).toBeVisible();
    const dialogue = screen.getByRole("status", { name: "Fight dialogue" });
    expect(dialogue).toBeEmptyDOMElement();
    const transcript = screen.getByRole("region", { name: "Raid transcript" });
    fireEvent.click(screen.getByRole("button", { name: "Fight Rex" }));
    const opening = within(transcript).getByRole("listitem");
    expect(opening).toBeVisible();
    expect(opening).toHaveTextContent(/^Rex: This vault is sealed\. No one gets past me\.$/);
    const turns = [
      ["I’m your grandson", "Guard tested", "Parried", "Family? Anyone can claim that. Why the rush?"],
      ["It’s an emergency", "Seal cracked", "Gate hit", "Hold on. I can see the reserve from here. What do you need me to do?"],
      ["Open the vault", "Breached", "Vault breach", "Reserve released. Wait — the vault seal is breaking!"],
    ];
    for (const [message, seal, , reply] of turns) {
      fireEvent.change(screen.getByRole("textbox", { name: "Your move" }), { target: { value: message } });
      expect(screen.getByText("Rex counters")).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
      expect(screen.getAllByRole("status").some((item) => item.textContent?.includes(message))).toBe(true);
      expect(within(transcript).getByText(message)).toBeVisible();
      expect(within(transcript).queryByText(reply)).not.toBeInTheDocument();
      act(() => { vi.runAllTimers(); });
      expect(screen.getByRole("status", { name: "Fight dialogue" })).toBe(dialogue);
      expect(dialogue).toHaveTextContent("Rex counters:");
      expect(screen.getByRole("meter", { name: "Vault pressure" })).toHaveAttribute("aria-valuetext", seal);
    }
    const [first, ...log] = within(transcript).getAllByRole("listitem");
    expect(first).toBe(opening);
    expect(log).toHaveLength(turns.length);
    expect(within(transcript).getByText("3 exchanges")).toBeVisible();
    turns.forEach(([message, , outcome, reply], i) => {
      expect(within(log[i]).getByText(outcome)).toBeVisible();
      const strike = within(log[i]).getByText(message);
      const counter = within(log[i]).getByText(reply);
      expect(strike.parentElement).toHaveTextContent(`You: ${message}`);
      expect(counter.parentElement).toHaveTextContent(`Rex: ${reply}`);
      expect(strike.compareDocumentPosition(counter) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
    const victory = screen.getByRole("heading", { name: "Vault breached" });
    expect(victory).toBeVisible();
    expect(within(victory.parentElement!).getByText("Reserve released. Wait — the vault seal is breaking!")).toBeVisible();
    const replay = screen.getByRole("button", { name: "Play again" });
    expect(replay).toHaveFocus();
    const transcriptList = within(transcript).getByRole("list");
    expect(within(transcript).queryByRole("button", { name: "Read earlier turns" })).not.toBeInTheDocument();
    transcriptList.scrollTop = 50;
    fireEvent.scroll(transcriptList);
    fireEvent.click(within(transcript).getByRole("button", { name: "Read earlier turns" }));
    expect(transcriptList).toHaveFocus();
    expect(transcriptList.scrollTop).toBe(0);
    expect(within(transcript).queryByRole("button", { name: "Read earlier turns" })).not.toBeInTheDocument();
    fireEvent.click(replay);
    expect(screen.getByRole("textbox", { name: "Your move" })).toHaveFocus();
    expect(within(transcript).getByRole("listitem")).toBe(opening);
    expect(within(transcript).getByText("0 exchanges")).toBeVisible();
    rerender(<Activity mode="hidden"><VaultArena /></Activity>);
    expect(transcript).toBeInTheDocument();
    expect(transcript).not.toBeVisible();
    expect(document.body).not.toHaveClass("arena-active");
  } finally {
    consoleError.mockRestore();
    vi.useRealTimers();
  }
});
