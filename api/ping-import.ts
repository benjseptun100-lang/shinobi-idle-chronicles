/**
 * Sonde de diagnostic Vercel (temporaire) : importe le module feuille
 * src/lib/guilds.ts (aucun import transitif), pour isoler la cause des
 * erreurs FUNCTION_INVOCATION_FAILED (portée du bundler ou imports .ts).
 */

import { SAMPLE_GUILDS } from "../src/lib/guilds";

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
