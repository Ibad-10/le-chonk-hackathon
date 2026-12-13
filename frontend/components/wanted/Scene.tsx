"use client";
import dynamic from "next/dynamic";
const Scene = dynamic(() => import("./WantedScene"), { ssr: false, loading: () => <div className="wanted-scene-fallback">Raising the vault…</div> });
export default Scene;
