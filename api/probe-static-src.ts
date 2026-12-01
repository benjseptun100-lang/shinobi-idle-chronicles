/**
 * Sonde de diagnostic Vercel (temporaire) : import STATIQUE sans extension
 * d'un module partagé de src/lib. Si cette fonction répond, les imports
 * statiques vers src/ sont agrégés à la construction.
 */

import { SAMPLE_GUILDS } from "../src/lib/guilds";

export default async function handler(
  a: unknown,
  b: unknown
): Promise<void> {
  const res = b as { status(code: number): { json(body: unknown): void } };
  res.status(200).json({ probe: "probe-static-src", guildes: SAMPLE_GUILDS.length });
}
