/**
 * Sonde de diagnostic Vercel (temporaire) : import STATIQUE sans extension
 * d'un fichier voisin du dossier api/. Si cette fonction répond, les
 * imports statiques entre fichiers api/ sont résolus à la construction.
 */

import ping from "./ping";

export default async function handler(
  a: unknown,
  b: unknown
): Promise<void> {
  const res = b as { status(code: number): { json(body: unknown): void } };
  res.status(200).json({ probe: "probe-static-api", pingType: typeof ping });
}
