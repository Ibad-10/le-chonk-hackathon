import type { Metadata } from "next";
import VaultArena from "./VaultArena";

export const metadata: Metadata = {
  title: "Vault Siege · Red Room",
  description: "A free, unranked practice fight against Rex. No account needed.",
};

export default function ArenaPage() {
  return <VaultArena />;
}
