import { NextResponse } from "next/server";
import { buildReport } from "@/engine/oracle";
import { simulateSignals } from "@/engine/simulate";
import { LIVE_SOURCES } from "@/engine/sources";
import type { OracleReport, Signal } from "@/engine/types";

export const dynamic = "force-dynamic";

const MIN_SIGNALS = 48;

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (!q) return NextResponse.json({ error: "Paramètre q manquant" }, { status: 400 });
  const liveWanted = url.searchParams.get("live") !== "0";

  const sources: OracleReport["sources"] = [];
  let live: Signal[] = [];
  if (liveWanted) {
    const results = await Promise.allSettled(LIVE_SOURCES.map((s) => s.fetch(q)));
    results.forEach((r, i) => {
      const ok = r.status === "fulfilled";
      const items = ok ? r.value.filter((s) => s.text) : [];
      sources.push({ name: LIVE_SOURCES[i].name, ok, count: items.length });
      live = live.concat(items);
    });
  }
  const sim = live.length >= MIN_SIGNALS ? [] : simulateSignals(q, MIN_SIGNALS + 24 - live.length);
  sources.push({ name: "Simulation", ok: true, count: sim.length });
  const mode: OracleReport["mode"] = live.length === 0 ? "simulation" : sim.length ? "hybrid" : "live";
  return NextResponse.json(buildReport(q, [...live, ...sim], mode, sources));
}
