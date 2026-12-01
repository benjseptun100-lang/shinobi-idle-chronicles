/**
 * Sonde de diagnostic Vercel (temporaire) : importe dynamiquement des
 * fichiers locaux du dossier api/ (avec et sans souligné, avec et sans
 * extension) pour déterminer la forme de spécificateur qui fonctionne
 * au runtime, et capture les messages d'erreur exacts.
 */

export default async function handler(
  a: unknown,
  b: unknown
): Promise<void> {
  const res = b as { status(code: number): { json(body: unknown): void } };
  const result: Record<string, unknown> = {};

  const essais: Array<[string, string]> = [
    ["helperAvecTs", "./_probe-helper.ts"],
    ["helperSansExt", "./_probe-helper"],
    ["helperAvecJs", "./_probe-helper.js"],
    ["pingAvecTs", "./ping.ts"],
    ["pingSansExt", "./ping"],
  ];
  for (const [cle, spec] of essais) {
    try {
      const m = (await import(/* @vite-ignore */ spec)) as Record<string, unknown>;
      result[cle] = { ok: true, cles: Object.keys(m).slice(0, 4) };
    } catch (e) {
      result[cle] = { ok: false, erreur: String(e).slice(0, 220) };
    }
  }

  res.status(200).json({ probe: "probe-dyn", ...result });
}
