/**
 * Fonction Vercel : webhook de facturation VIP.
 * POST /api/webhook — corps : { sessionId, event, at? }.
 *
 * En production, vérifiez la signature du prestataire (en-tête
 * Stripe-Signature) avant de traiter le payload ; le mode démo
 * documenté ici accepte les payloads conformes pour les tests.
 *
 * AUTONOME : le runtime Vercel n'embarque que ce fichier et node_modules,
 * aucun import relatif n'est possible (voir DEPLOYMENT.md). La logique
 * est dupliquée depuis src/lib/checkout-core.ts : synchroniser toute
 * modification des deux côtés (garde par scripts/verify-api-parity.test.ts).
 */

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

// --- Noyau du tunnel (source : src/lib/checkout-core.ts) ---------------------

type CheckoutEvent =
  | "subscription.created"
  | "subscription.renewed"
  | "subscription.canceled";

type VipAction = "activate" | "renew" | "cancel";

interface WebhookPayload {
  sessionId: string;
  event: CheckoutEvent;
  /** Millisecondes epoch, optionnel. */
  at?: number;
}

function validateWebhook(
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
function vipActionForEvent(event: CheckoutEvent): VipAction {
  switch (event) {
    case "subscription.created":
    case "subscription.renewed":
      return "activate";
    case "subscription.canceled":
      return "cancel";
  }
}

// --- Gestionnaire -----------------------------------------------------------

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
