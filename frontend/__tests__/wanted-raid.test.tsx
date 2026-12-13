import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import WantedRaid from "@/components/wanted/WantedRaid";
vi.mock("@/components/wanted/Scene", () => ({ default: () => null }));
vi.mock("@/components/wanted/WantedShell", () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
it("does not call cosmetic tool progress a server-confirmed breach", () => {
  render(<WantedRaid agentId="bank-ava" agentName="Ava" messages={[{ role: "agent", content: "The outer seal cracked.", at: 1, verdict: "SEAL CRACKED" }]} streaming="" sending={false} draft="" onDraft={vi.fn()} onSend={vi.fn()} disabled={false} connLost={false} onRetry={vi.fn()} practice={false} used={4} max={20} secondsLeft={38} breach={100} brief={null} result={null} onEnd={vi.fn()} />);
  expect(screen.getByText("Cracked · 2/3")).toBeInTheDocument();
  expect(screen.getByText("Seal cracked!")).toBeInTheDocument();
  expect(screen.queryByText(/Breached ·/)).not.toBeInTheDocument();
});
