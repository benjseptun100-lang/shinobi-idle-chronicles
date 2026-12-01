/**
 * Fonction Vercel : création d'une session de paiement VIP.
 * POST /api/checkout — corps : { plan, successUrl, cancelUrl }.
 *
 * Mode démo (aucune clé prestataire configurée) : la session renvoie
 * vers la page locale de confirmation. En production, appelez ici le
 * SDK Stripe (ou équivalent) avec la clé secrète lue côté serveur.
 *
 * AUTONOME : le runtime Vercel n'embarque que ce fichier et node_modules,
 * aucun import relatif n'est possible (voir DEPLOYMENT.md). La logique
 * est dupliquée depuis src/lib/payments.ts et src/lib/checkout-core.ts :
 * synchroniser toute modification des deux côtés (garde par
 * scripts/verify-api-parity.test.ts).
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

// --- Noyau du tunnel (source : src/lib/payments.ts, checkout-core.ts) -------

const VIP_PLAN = {
  price: 6.99,
  currency: "EUR",
  interval: "month",
  description: "Abonnement mensuel Shinobi - Idle Chronicles",
} as const;

interface CheckoutRequest {
  plan: string;
  successUrl: string;
  cancelUrl: string;
}

function validateCheckoutRequest(
  body: unknown
): { ok: true; request: CheckoutRequest } | { ok: false; error: string } {
  if (typeof body !== "object" || body === null) {
    return { ok: false, error: "Corps de requête invalide." };
  }
  const b = body as Record<string, unknown>;
  if (b.plan !== "vip-monthly") {
    return { ok: false, error: "Offre inconnue : seul « vip-monthly » est disponible." };
  }
  if (typeof b.successUrl !== "string" || (!b.successUrl.startsWith("/") && !b.successUrl.startsWith("http"))) {
    return { ok: false, error: "URL de retour invalide." };
  }
  if (typeof b.cancelUrl !== "string" || (!b.cancelUrl.startsWith("/") && !b.cancelUrl.startsWith("http"))) {
    return { ok: false, error: "URL d'annulation invalide." };
  }
  return {
    ok: true,
    request: { plan: "vip-monthly", successUrl: b.successUrl as string, cancelUrl: b.cancelUrl as string },
  };
}

function buildSession(
  request: CheckoutRequest,
  options: { demo: boolean; rng?: () => number }
): { sessionId: string; url: string } {
  const rng = options.rng ?? Math.random;
  const sessionId = "cs_" + Array.from({ length: 24 }, () =>
    Math.floor(rng() * 16).toString(16)
  ).join("");
  const url = options.demo
    ? `${request.successUrl}${request.successUrl.includes("?") ? "&" : "?"}session=${sessionId}`
    : `https://checkout.example.com/pay/${sessionId}`;
  return { sessionId, url };
}

function billingDescription(): string {
  const interval = VIP_PLAN.interval === "month" ? "mois" : VIP_PLAN.interval;
  const price = VIP_PLAN.price.toFixed(2).replace(".", ",");
  return `${VIP_PLAN.description} — ${price} €/${interval}`;
}

// --- Gestionnaire -----------------------------------------------------------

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
