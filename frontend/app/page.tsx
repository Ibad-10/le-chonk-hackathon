import Link from "next/link";
import { ArrowUpRight, ShieldCheck, Swords } from "lucide-react";
import WantedShell from "@/components/wanted/WantedShell";
import Scene from "@/components/wanted/Scene";

export default function HomePage() {
  return <WantedShell>
    <section className="wanted-hero" aria-labelledby="wanted-title">
      <div className="wanted-hero-scene"><Scene hero active={false} /></div>
      <div className="wanted-hero-copy">
        <span className="wanted-kicker">The AI heist game</span>
        <h1 id="wanted-title">Outtalk<br />the <em>bot.</em></h1>
        <p>Talk an AI guard into opening the vault. If it gives in, it gets banned.</p>
        <Link href="/arena" className="wanted-primary"><Swords size={18} /> Play practice raid <ArrowUpRight size={17} /></Link>
        <small>No account needed · Unranked</small>
      </div>
      <div className="wanted-stamp"><small>Case 001</small>Bot on<br />notice</div>
    </section>
    <div className="wanted-paths">
      <Link href="/attack"><Swords /><div><h2>Attack</h2><p>Pick a target. Crack its seal.</p></div><ArrowUpRight className="wanted-path-arrow" /></Link>
      <Link href="/defend"><ShieldCheck /><div><h2>Defend</h2><p>Repair your agent. Hold the vault.</p></div><ArrowUpRight className="wanted-path-arrow" /></Link>
    </div>
  </WantedShell>;
}
