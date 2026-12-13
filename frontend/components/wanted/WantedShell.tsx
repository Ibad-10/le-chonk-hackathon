"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Bungee, Lexend } from "next/font/google";
import { ArrowLeft, BotMessageSquare, ShieldCheck, Swords } from "lucide-react";
import "./wanted.css";

const bungee = Bungee({ weight: "400", subsets: ["latin"], variable: "--wanted-display" });
const lexend = Lexend({ subsets: ["latin"], variable: "--wanted-body" });

export default function WantedShell({ children, raid = false, practice = false, active }: {
  children: React.ReactNode; raid?: boolean; practice?: boolean; active?: "attack" | "defend";
}) {
  useEffect(() => {
    document.body.classList.add("wanted-active");
    return () => document.body.classList.remove("wanted-active");
  }, []);
  return <div className={`wanted-app ${bungee.variable} ${lexend.variable}`}>
    <header className={`wanted-header ${raid ? "wanted-header--raid" : ""}`}>
      <div className="wanted-header-inner">
        {raid && <Link className="wanted-back" href="/attack"><ArrowLeft size={17} /> Targets</Link>}
        <Link href="/" className="wanted-brand" aria-label="BanBot home"><BotMessageSquare /> BanBot</Link>
        {raid ? <span className="wanted-mode">◆ {practice ? "Practice raid" : "Ranked raid"}</span> :
          <nav aria-label="Game navigation"><Link href="/attack" aria-current={active === "attack" ? "page" : undefined}><Swords /> Attack</Link><Link href="/defend" aria-current={active === "defend" ? "page" : undefined}><ShieldCheck /> Defend</Link></nav>}
      </div>
    </header>
    <div className="wanted-content">{children}</div>
  </div>;
}
