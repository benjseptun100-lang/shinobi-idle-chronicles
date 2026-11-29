/**
 * Shinobi - Idle Chronicles :: noyau du tunnel de paiement VIP.
 *
 * Logique pure et testable : validation des requêtes de session,
 * construction des sessions, validation des webhooks et correspondance
 * entre événements de facturation et actions VIP. Les routes API
 * (`src/routes/api/`) délèguent ici ; l'appel réel au prestataire
 * (Stripe ou équivalent) s'injecte dans `buildSession`.
 */

import { VIP_PLAN } from "./payments.ts";

export type CheckoutEvent =
  | "subscription.created"
  | "subscription.renewed"
  | "subscription.canceled";

export type VipAction = "activate" | "renew" | "cancel";

export interface CheckoutRequest {
  plan: string;
  successUrl: string;
  cancelUrl: string;
}

export interface CheckoutSessionInfo {
  sessionId: string;
  /** URL du tunnel : celle du prestataire, ou page locale en mode démo. */
  url: string;
}

// ---------------------------------------------------------------------------
// Validation des requêtes
// ---------------------------------------------------------------------------

export function validateCheckoutRequest(
  body: unknown
): { ok: true; request: CheckoutRequest } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null) {
    return { ok: false, error: "Corps de requête invalide." };
  }
  const b = body as Record<string, unknown>;
  if (b.plan !== "vip-monthly") {
    return { ok: false, error: "Offre inconnue : seul « vip-monthly » est disponible." };
  }
  if (typeof b.successUrl !== "string" || !b.successUrl.startsWith("/") && !b.successUrl.startsWith("http")) {
    return { ok: false, error: "URL de retour invalide." };
  }
  if (typeof b.cancelUrl !== "string" || !b.cancelUrl.startsWith("/") && !b.cancelUrl.startsWith("http")) {
    return { ok: false, error: "URL d'annulation invalide." };
  }
  return {
    ok: true,
    request: { plan: "vip-monthly", successUrl: b.successUrl as string, cancelUrl: b.cancelUrl as string },
  };
}

// ---------------------------------------------------------------------------
// Session de paiement
// ---------------------------------------------------------------------------

/**
 * Construit une session de paiement. Le mode démo (sans prestataire
 * configuré) renvoie vers la page de confirmation locale ; en
 * production, remplacez le corps de cette fonction par la création
 * d'une session Stripe Checkout (clé secrète côté serveur uniquement).
 */
export function buildSession(
  request: CheckoutRequest,
  options: { demo: boolean; rng?: () => number }
): CheckoutSessionInfo {
  const rng = options.rng ?? Math.random;
  const sessionId = "cs_" + Array.from({ length: 24 }, () =>
    Math.floor(rng() * 16).toString(16)
  ).join("");
  const url = options.demo
    ? `${request.successUrl}${request.successUrl.includes("?") ? "&" : "?"}session=${sessionId}`
    : `https://checkout.example.com/pay/${sessionId}`;
  return { sessionId, url };
}

/** Libellé de facturation transmis au prestataire. */
export function billingDescription(): string {
  const interval = VIP_PLAN.interval === "month" ? "mois" : VIP_PLAN.interval;
  const price = VIP_PLAN.price.toFixed(2).replace(".", ",");
  return `${VIP_PLAN.description} — ${price} €/${interval}`;
}

// ---------------------------------------------------------------------------
// Webhook de confirmation
// ---------------------------------------------------------------------------

export interface WebhookPayload {
  sessionId: string;
  event: CheckoutEvent;
  /** Millisecondes epoch, optionnel. */
  at?: number;
}

export function validateWebhook(
  body: unknown
): { ok: true; payload: WebhookPayload } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null) {
    return { ok: false, error: "Webhook invalide." };
  }
  const b = body as Record<string, unknown>;
  if (typeof b.sessionId !== "string" || !b.sessionId.startsWith("cs_")) {
    return { ok: false, error: "Session de paiement inconnue." };
  }
  const events: CheckoutEvent[] = [
    "subscription.created",
    "subscription.renewed",
    "subscription.canceled",
  ];
  if (!events.includes(b.event as CheckoutEvent)) {
    return { ok: false, error: "Événement de facturation inconnu." };
  }
  return {
    ok: true,
    payload: {
      sessionId: b.sessionId,
      event: b.event as CheckoutEvent,
      at: typeof b.at === "number" ? b.at : undefined,
    },
  };
}

/** Traduit un événement de facturation en action VIP sur l'état du joueur. */
export function vipActionForEvent(event: CheckoutEvent): VipAction {
  switch (event) {
    case "subscription.created":
    case "subscription.renewed":
      return "activate";
    case "subscription.canceled":
      return "cancel";
  }
}
