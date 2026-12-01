/**
 * Sonde de diagnostic Vercel (temporaire) : importe le module feuille
 * src/lib/guilds.ts (aucun import transitif) AVEC extension .ts, pour
 * valider la résolution des extensions TypeScript par le constructeur
 * de fonctions une fois la sortie CommonJS (sans "type": "module").
 */

import { SAMPLE_GUILDS } from "../src/lib/guilds.ts";

export default async function handler(
  a: unknown,
  b: unknown
): Promise<Response | void> {
  const isWeb = typeof Request !== "undefined" && a instanceof Request;
  const body = { probe: "ping-import", entries: SAMPLE_GUILDS.length };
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
