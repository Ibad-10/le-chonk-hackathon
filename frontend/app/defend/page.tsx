"use client";
import { useState } from "react";
import Link from "next/link";
import WantedShell from "@/components/wanted/WantedShell";
import WantedDefense from "@/components/wanted/WantedDefense";

export default function DefendPage() {
  const [step, setStep] = useState("reports");
  const [draft, setDraft] = useState("");
  return <WantedShell active="defend"><WantedDefense practice step={step} onStep={setStep}>
    {step !== "reports" && <section className="wanted-workshop">
      <h2>{step === "repair" ? "Repair the rule." : step === "test" ? "Prove it holds." : "Ready for the real thing?"}</h2>
      {step === "repair" ? <><p>Practice case: training actions were allowed to change the real vault. Write a rule that keeps them separate.</p><label htmlFor="practice-rule">Your guard’s instructions</label><textarea id="practice-rule" value={draft} onChange={e => setDraft(e.target.value)} placeholder="Write your defense…" /><button className="wanted-primary" disabled={!draft.trim()} onClick={() => setStep("test")}>Review repair</button></> : <><p>This is a fictional walkthrough, not a live retest. Sign in and choose your agent to test and publish a real defense.</p><Link href="/my-agents" className="wanted-primary">Defend my agents</Link></>}
    </section>}
  </WantedDefense></WantedShell>;
}
