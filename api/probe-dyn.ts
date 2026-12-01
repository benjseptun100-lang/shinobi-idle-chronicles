/**
 * Sonde de diagnostic Vercel (temporaire) : importe dynamiquement le
 * module feuille src/lib/guilds.ts à l'intérieur du gestionnaire, en
 * capturant le message d'erreur exact du runtime si le chargement
 * échoue. Révèle la raison précise des FUNCTION_INVOCATION_FAILED.
 */

export default async function handler(
  a: unknown,
  b: unknown
): Promise<void> {
  const res = b as { status(code: number): { json(body: unknown): void } };
  const result: Record<string, unknown> = {};

  try {
    const m = await import("../src/lib/guilds.ts");
    result.avecExtension = { ok: true, exports: Object.keys(m).length };
  } catch (e) {
    result.avecExtension = { ok: false, erreur: String(e) };
  }

  try {
    const m = await import("../src/lib/guilds");
    result.sansExtension = { ok: true, exports: Object.keys(m).length };
  } catch (e) {
    result.sansExtension = { ok: false, erreur: String(e) };
  }

  try {
    const m = await import("zod");
    result.zod = { ok: true, exports: Object.keys(m).length };
  } catch (e) {
    result.zod = { ok: false, erreur: String(e) };
  }

  res.status(200).json({ probe: "probe-dyn", ...result });
}
