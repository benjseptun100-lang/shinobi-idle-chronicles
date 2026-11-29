/**
 * Route API : webhook de facturation VIP.
 * POST /api/webhook — corps : { sessionId, event, at? }.
 *
 * En production, vérifiez la signature du prestataire (en-tête
 * Stripe-Signature) avant de traiter le payload ; le mode démo
 * documenté ici accepte les payloads conformes pour les tests.
 */

import { createServerFileRoute } from "@tanstack/start/server";
import { validateWebhook, vipActionForEvent } from "../../lib/checkout-core.ts";

export const Route = createServerFileRoute("/api/webhook").handler(async ({ request }) => {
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
    return new Response(JSON.stringify({ error: "Webhook invalide." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const validated = validateWebhook(body);
  if (!validated.ok) {
    return new Response(JSON.stringify({ error: validated.error }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const action = vipActionForEvent(validated.payload.event);
  // TODO production : persister l'action (base de données de progression,
  // guildes et marché) et propager l'état VIP au client via syncCloud.
  return new Response(JSON.stringify({ ok: true, action, sessionId: validated.payload.sessionId }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
