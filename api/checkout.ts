/**
 * Fonction Vercel : création d'une session de paiement VIP.
 * POST /api/checkout — corps : { plan, successUrl, cancelUrl }.
 *
 * Mode démo (aucune clé prestataire configurée) : la session renvoie
 * vers la page locale de confirmation. En production, appelez ici le
 * SDK Stripe (ou équivalent) avec la clé secrète lue côté serveur.
 *
 * Style d'invocation classique Vercel (req, res) : le runtime zero-config
 * appelle les fonctions api/* avec (VercelRequest, VercelResponse).
 */

import { VIP_PLAN } from "../src/lib/payments.ts";
import { buildSession, billingDescription, validateCheckoutRequest } from "../src/lib/checkout-core.ts";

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
    res.status(400).json({ error: "Corps de requête invalide." });
    return;
  }

  const validated = validateCheckoutRequest(body);
  if (!validated.ok) {
    res.status(400).json({ error: validated.error });
    return;
  }

  const demo = !process.env.STRIPE_SECRET_KEY;
  const session = buildSession(validated.request, { demo });

  res.status(200).json({
    sessionId: session.sessionId,
    url: session.url,
    plan: "vip-monthly",
    amount: VIP_PLAN.price,
    currency: VIP_PLAN.currency,
    description: billingDescription(),
    demo,
  });
}
