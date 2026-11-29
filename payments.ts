/**
 * Shinobi - Idle Chronicles :: intégration de l'abonnement VIP.
 *
 * Offre fixée à 6,99 €/mois : coffre mensuel (1 000 pièces de marché),
 * Miroir des Anciens et badge VIP. Les fonctions de tunnel d'achat
 * délèguent au prestataire de paiement ; aucune clé n'est embarquée ici.
 */

import type { PlayerState } from "./game.ts";

export const VIP_PLAN = {
  /** Libellé affiché dans l'interface. */
  label: "Passe Shinobi VIP",
  price: 6.99,
  currency: "EUR",
  interval: "month" as const,
  /** Description facturée au prestataire. */
  description: "Abonnement mensuel Shinobi - Idle Chronicles",
} as const;

export const VIP_BENEFITS = [
  {
    id: "coffre-mensuel",
    title: "Coffre VIP mensuel",
    description: "1 000 pièces de marché offertes chaque mois.",
  },
  {
    id: "miroir-anciens",
    title: "Miroir des Anciens",
    description: "Invocation quotidienne bonus au Miroir des Anciens.",
  },
  {
    id: "badge-vip",
    title: "Badge VIP",
    description: "Badge affiché sur votre profil et dans votre guilde.",
  },
] as const;

/** Pièces de marché contenues dans le coffre mensuel VIP. */
export const VIP_CHEST_MARKET_COINS = 1000;

export interface VipState {
  active: boolean;
  since: number | null;
  /** ISO de la dernière ouverture du coffre mensuel, ou null. */
  lastChestAt: string | null;
}

// ---------------------------------------------------------------------------
// Tunnel d'achat
// ---------------------------------------------------------------------------

export interface CheckoutSession {
  /** URL du tunnel de paiement du prestataire. */
  url: string;
  /** Référence de session, à conserver pour la confirmation. */
  sessionId: string;
}

export interface CheckoutConfig {
  /** Point d'entrée de votre backend de paiement (ex. Stripe Checkout). */
  endpoint: string;
  /** URL de retour après paiement réussi. */
  successUrl: string;
  /** URL d'annulation. */
  cancelUrl: string;
}

/**
 * Ouvre une session de paiement pour l'abonnement VIP.
 * Appelle votre backend, qui crée la session côté prestataire.
 */
export async function createVipCheckout(
  config: CheckoutConfig
): Promise<CheckoutSession> {
  const res = await fetch(config.endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      plan: "vip-monthly",
      price: VIP_PLAN.price,
      currency: VIP_PLAN.currency,
      interval: VIP_PLAN.interval,
      successUrl: config.successUrl,
      cancelUrl: config.cancelUrl,
    }),
  });
  if (!res.ok) {
    throw new Error(`Échec de création de la session de paiement (HTTP ${res.status}).`);
  }
  const body = (await res.json()) as Partial<CheckoutSession>;
  if (typeof body.url !== "string" || typeof body.sessionId !== "string") {
    throw new Error("Réponse de paiement invalide.");
  }
  return { url: body.url, sessionId: body.sessionId };
}

/**
 * Confirme l'abonnement après retour du tunnel de paiement.
 * `subscriptionActive` vient de la vérification serveur (webhook).
 */
export function activateVip(state: VipState, now = Date.now()): VipState {
  if (state.active) return state;
  return { active: true, since: now, lastChestAt: state.lastChestAt };
}

export function deactivateVip(state: VipState): VipState {
  return { active: false, since: null, lastChestAt: null };
}

export function isVipActive(state: VipState): boolean {
  return state.active;
}

/**
 * Le coffre VIP est disponible une fois par mois calendaire.
 * Renvoie la date ISO d'ouverture si un coffre est disponible.
 */
export function vipChestAvailable(state: VipState, now = new Date()): boolean {
  if (!state.active) return false;
  if (!state.lastChestAt) return true;
  const last = new Date(state.lastChestAt);
  return (
    last.getUTCFullYear() !== now.getUTCFullYear() ||
    last.getUTCMonth() !== now.getUTCMonth()
  );
}

/** Enregistre l'ouverture du coffre du mois en cours. */
export function openVipChest(state: VipState, now = new Date()): VipState {
  if (!vipChestAvailable(state, now)) {
    throw new Error("Le coffre VIP du mois a déjà été ouvert.");
  }
  return { ...state, lastChestAt: now.toISOString() };
}

/** Contenu du coffre mensuel (pièces de marché + bonus). */
export function vipChestContents(): { marketCoins: number } {
  return { marketCoins: VIP_CHEST_MARKET_COINS };
}

/**
 * Bonus VIP appliqués aux calculs du moteur (utile à terme) :
 * +10 % de gains hors-ligne quand l'abonnement est actif.
 */
export function vipIdleMultiplier(vip: VipState): number {
  return vip.active ? 1.1 : 1;
}

export type { PlayerState };
