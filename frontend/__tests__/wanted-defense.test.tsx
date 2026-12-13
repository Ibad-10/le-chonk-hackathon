import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import WantedDefense from "@/components/wanted/WantedDefense";
import { MOCK_LOGBOOK } from "@/lib/mock";
vi.mock("@/components/wanted/Scene", () => ({ default: () => null }));

describe("Wanted defense replay", () => {
  it("reads top-level recorded losses when analyst groups have no nested entries", () => {
    const entry = MOCK_LOGBOOK.groups[0].entries[0];
    const group = { ...MOCK_LOGBOOK.groups[0], entries: undefined };
    render(<WantedDefense logbook={{ ...MOCK_LOGBOOK, entries: [entry], groups: [group as unknown as typeof MOCK_LOGBOOK.groups[number]] }} onStep={vi.fn()} />);
    expect(screen.queryByText("No breaches")).not.toBeInTheDocument();
    expect(screen.getByText(entry.transcript[0].content)).toBeInTheDocument();
    expect(screen.getByText(MOCK_LOGBOOK.groups[0].root_cause)).toBeInTheDocument();
  });
  it("routes Publish to the publish workflow", () => {
    const step = vi.fn();
    render(<WantedDefense practice onStep={step} />);
    fireEvent.click(screen.getByRole("button", { name: /04.*Publish/ }));
    expect(step).toHaveBeenCalledWith("upgrade");
  });
});
