/**
 * Fonction Vercel : webhook de facturation VIP.
 * POST /api/webhook — corps : { sessionId, event, at? }.
 *
 * En production, vérifiez la signature du prestataire (en-tête
 * Stripe-Signature) avant de traiter le payload ; le mode démo
 * documenté ici accepte les payloads conformes pour les tests.
 *
 * Style d'invocation classique Vercel (req, res) : le runtime zero-config
 * appelle les fonctions api/* avec (VercelRequest, VercelResponse).
 */

import { validateWebhook, vipActionForEvent } from "../src/lib/checkout-core.ts";

/** Style d'invocation classique des fonctions Vercel (req/res). */
interface VercelReq {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}
interface VercelRes {
  status(code: number): VercelRes;
  json(payload: unknown): void;
}

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Méthode non autorisée." });
    return;
  }

  const body = req.body;
  if (typeof body !== "object" || body === null) {
    res.status(400).json({ error: "Webhook invalide." });
    return;
  }

  const validated = validateWebhook(body);
  if (!validated.ok) {
    res.status(400).json({ error: validated.error });
    return;
  }

  const action = vipActionForEvent(validated.payload.event);
  // TODO production : persister l'action (base de données de progression,
  // guildes et marché) et propager l'état VIP au client via syncCloud.
  res.status(200).json({ ok: true, action, sessionId: validated.payload.sessionId });
}
