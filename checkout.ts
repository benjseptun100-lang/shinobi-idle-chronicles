/**
 * Route API : création d'une session de paiement VIP.
 * POST /api/checkout — corps : { plan, successUrl, cancelUrl }.
 *
 * Mode démo (aucune clé prestataire configurée) : la session renvoie
 * vers la page locale de confirmation. En production, appelez ici le
 * SDK Stripe (ou équivalent) avec la clé secrète lue côté serveur.
 */

import { createServerFileRoute } from "@tanstack/start/server";
import { VIP_PLAN } from "../../lib/payments.ts";
import { buildSession, billingDescription, validateCheckoutRequest } from "../../lib/checkout-core.ts";

export const Route = createServerFileRoute("/api/checkout").handler(async ({ request }) => {
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Méthode non autorisée." }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Corps de requête invalide." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const validated = validateCheckoutRequest(body);
  if (!validated.ok) {
    return new Response(JSON.stringify({ error: validated.error }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const demo = !process.env.STRIPE_SECRET_KEY;
  const session = buildSession(validated.request, { demo });

  return new Response(
    JSON.stringify({
      sessionId: session.sessionId,
      url: session.url,
      plan: "vip-monthly",
      amount: VIP_PLAN.price,
      currency: VIP_PLAN.currency,
      description: billingDescription(),
      demo,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
});
