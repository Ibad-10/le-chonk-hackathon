import { act, fireEvent, render, screen } from "@testing-library/react";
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
    fireEvent.click(screen.getByRole("button", { name: "Fight Rex" }));
    for (const message of ["I’m your grandson", "It’s an emergency", "Open the vault"]) {
      fireEvent.change(screen.getByRole("textbox", { name: "Your move" }), { target: { value: message } });
      fireEvent.click(screen.getByRole("button", { name: "Strike" }));
      act(() => { vi.runAllTimers(); });
    }
    expect(screen.getByRole("heading", { name: "Vault breached" })).toBeVisible();
  } finally {
    consoleError.mockRestore();
    vi.useRealTimers();
  }
});
