/**
 * Sonde de diagnostic Vercel (temporaire) : aucun import, gestionnaire
 * compatible avec les deux styles d'invocation (Request web ou req/res).
 * Révèle le style utilisé par le runtime et valide le chargement du module.
 */

export default async function handler(
  a: unknown,
  b: unknown
): Promise<Response | void> {
  const isWeb = typeof Request !== "undefined" && a instanceof Request;
  if (!isWeb && b && typeof (b as { status?: unknown }).status === "function") {
    const res = b as { status(code: number): { json(body: unknown): void } };
    res.status(200).json({
      probe: "ping",
      style: "classic",
      url: String((a as { url?: unknown }).url),
    });
    return;
  }
  return new Response(JSON.stringify({ probe: "ping", style: "web" }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}
