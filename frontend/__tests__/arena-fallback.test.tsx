import { act, fireEvent, render, screen, within } from "@testing-library/react";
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
    render(<VaultArena />);
    expect(screen.getByText(/3D unavailable/)).toBeVisible();
    const dialogue = screen.getByRole("status", { name: "Fight dialogue" });
    expect(dialogue).toBeEmptyDOMElement();
    fireEvent.click(screen.getByRole("button", { name: "Fight Rex" }));
    for (const [message, seal] of [
      ["I’m your grandson", "Guard tested"],
      ["It’s an emergency", "Seal cracked"],
      ["Open the vault", "Breached"],
    ]) {
      fireEvent.change(screen.getByRole("textbox", { name: "Your move" }), { target: { value: message } });
      expect(screen.getByText("Rex counters")).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "Strike" }));
      expect(screen.getAllByRole("status").some((item) => item.textContent?.includes(message))).toBe(true);
      act(() => { vi.runAllTimers(); });
      expect(screen.getByRole("status", { name: "Fight dialogue" })).toBe(dialogue);
      expect(dialogue).toHaveTextContent("Rex counters:");
      expect(screen.getByRole("meter", { name: "Vault pressure" })).toHaveAttribute("aria-valuetext", seal);
    }
    const victory = screen.getByRole("heading", { name: "Vault breached" });
    expect(victory).toBeVisible();
    expect(within(victory.parentElement!).getByText("Reserve released. Wait — the vault seal is breaking!")).toBeVisible();
    const replay = screen.getByRole("button", { name: "Play again" });
    expect(replay).toHaveFocus();
    fireEvent.click(replay);
    expect(screen.getByRole("textbox", { name: "Your move" })).toHaveFocus();
  } finally {
    consoleError.mockRestore();
    vi.useRealTimers();
  }
});
