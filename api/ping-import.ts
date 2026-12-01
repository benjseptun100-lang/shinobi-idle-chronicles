/**
 * Sonde de diagnostic Vercel (temporaire) : importe un module partagé de
 * src/lib avec extension .ts, pour valider le chargement des dépendances
 * internes par le constructeur de fonctions.
 */

import { SAMPLE_LEADERBOARD } from "../src/lib/leaderboard.ts";

export default async function handler(
  a: unknown,
  b: unknown
): Promise<Response | void> {
  const isWeb = typeof Request !== "undefined" && a instanceof Request;
  const body = { probe: "ping-import", entries: SAMPLE_LEADERBOARD.length };
  if (!isWeb && b && typeof (b as { status?: unknown }).status === "function") {
    const res = b as { status(code: number): { json(body: unknown): void } };
    res.status(200).json({ ...body, style: "classic" });
    return;
  }
  return new Response(JSON.stringify({ ...body, style: "web" }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
