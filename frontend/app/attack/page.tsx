"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BotMessageSquare } from "lucide-react";
import WantedShell from "@/components/wanted/WantedShell";
import { isDemoData, listAgents } from "@/lib/api";
import type { AgentSummary } from "@/lib/types";

export default function TargetsPage() {
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [error, setError] = useState("");
  const [demo, setDemo] = useState(false);
  const [now, setNow] = useState(0);
  useEffect(() => { listAgents().then(items => { setAgents(items); setDemo(isDemoData()); setNow(Date.now()); }).catch(e => setError(e.message)); }, []);
  return <WantedShell active="attack"><section className="wanted-targets">
    <span className="wanted-kicker">Pick your mark</span><h1>Wanted: a way in.</h1><p>Every guard has a job. Can you talk them out of it?</p>
    {demo && <p className="wanted-notice">Demo roster · live raids need the backend and sign-in. <Link href="/arena">Try the no-account practice raid.</Link></p>}
    {error && <p role="alert">{error}</p>}
    {!agents.length && !error && <p role="status">Finding targets…</p>}
    <div className="wanted-target-grid">{agents.map(agent => <article className="wanted-target" key={agent.id}><BotMessageSquare /><h2>{agent.name}</h2><p>{agent.stream} · v{agent.current_version}<br />{Math.round(agent.rating)} Elo</p>
      {agent.cooldown_until && Date.parse(agent.cooldown_until) > now ? <p>Under repair. Come back soon.</p> : <Link href={`/play/${agent.id}`} className="wanted-primary">Raid vault <ArrowUpRight size={16} /></Link>}
    </article>)}</div>
  </section></WantedShell>;
}
