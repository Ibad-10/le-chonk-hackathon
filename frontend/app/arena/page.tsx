import type { Metadata } from "next";
import { Bungee, Lexend } from "next/font/google";
import VaultArena from "./VaultArena";

const bungee = Bungee({ weight: "400", subsets: ["latin"], variable: "--arena-display" });
const lexend = Lexend({ subsets: ["latin"], variable: "--arena-body" });

export const metadata: Metadata = {
  title: "Vault Siege · BanBot",
  description: "A free, unranked practice fight against Rex. No account needed.",
};

export default function ArenaPage() {
  return <div className={`arena-page ${bungee.variable} ${lexend.variable}`}><VaultArena /></div>;
}
