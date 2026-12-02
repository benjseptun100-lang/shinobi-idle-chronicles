/**
 * Boutique d'échange de fragments : conversion des fragments en ryō, en
 * équipement ou en booster temporaire d'expérience, à des taux indexés sur
 * la progression (niveau du joueur, sceaux du Kage). Module pur et testable.
 */

import { shopStock } from "./market.ts";

/** Identifiants des offres de la boutique d'échange. */
export type ExchangeOfferId = "bourse" | "coffre" | "ferveur";

export interface ExchangeOffer {
  id: ExchangeOfferId;
  name: string;
  icon: string;
  description: string;
}

/** Catalogue des offres, affiché tel quel par l'échoppe. */
export const EXCHANGE_OFFERS: ExchangeOffer[] = [
  {
    id: "bourse",
    name: "Bourse du marchand",
    icon: "💰",
    description: "Échangez vos fragments contre des ryō au cours du jour.",
  },
  {
    id: "coffre",
    name: "Coffre d'équipement",
    icon: "🎁",
    description: "Un article d'échoppe non possédé, tiré au hasard.",
  },
  {
    id: "ferveur",
    name: "Ferveur du dojo",
    icon: "🔥",
    description: "Expérience des missions doublée pendant 2 heures.",
  },
];

/** Durée du booster d'expérience de la Ferveur du dojo. */
export const FERVEUR_MS = 2 * 3_600_000;
/** Coût fixe de la Ferveur du dojo, en fragments. */
export const FERVEUR_COST = 150;

/** Coût de la bourse, indexé sur le niveau (40 au niveau 1, 130 au niveau 40). */
export function bourseCost(level: number): number {
  return 40 + Math.floor(Math.max(0, level) / 4) * 10;
}

/** Ryô obtenus par la bourse, indexés sur le niveau et les sceaux du Kage. */
export function bourseRyo(level: number, seals: number): number {
  const base = 600 + Math.max(0, level) * 90;
  // Chaque sceau du Kage améliore le cours de 5 % (plafonné à 20 sceaux).
  const bonus = 1 + Math.min(Math.max(0, seals), 20) * 0.05;
  return Math.round(base * bonus);
}

/** Coût du coffre d'équipement, indexé sur le niveau. */
export function coffreCost(level: number): number {
  return 100 + Math.floor(Math.max(0, level) / 5) * 20;
}

/** Contexte d'échange : état du joueur nécessaire au calcul. */
export interface ExchangeContext {
  fragments: number;
  level: number;
  seals: number;
  /** Identifiants des articles d'échoppe déjà possédés. */
  owned: string[];
  /** Fin du booster d'expérience actif (ms), ou null. */
  expEndsAt: number | null;
  now: number;
}

export type ExchangeResult =
  | { ok: true; kind: "bourse"; cost: number; ryo: number }
  | { ok: true; kind: "coffre"; cost: number; itemId: string }
  | { ok: true; kind: "ferveur"; cost: number; expEndsAt: number }
  | { ok: false; error: string };

/**
 * Applique une offre d'échange : vérifie les fonds, calcule le produit et
 * le coût. Déterministe si `rng` est fourni (tirage du coffre).
 */
export function exchangeFragments(
  offerId: ExchangeOfferId,
  ctx: ExchangeContext,
  rng: () => number = Math.random
): ExchangeResult {
  if (offerId === "bourse") {
    const cost = bourseCost(ctx.level);
    if (ctx.fragments < cost) {
      return { ok: false, error: `Fragments insuffisants (${cost} requis).` };
    }
    return { ok: true, kind: "bourse", cost, ryo: bourseRyo(ctx.level, ctx.seals) };
  }
  if (offerId === "coffre") {
    const cost = coffreCost(ctx.level);
    if (ctx.fragments < cost) {
      return { ok: false, error: `Fragments insuffisants (${cost} requis).` };
    }
    const pool = shopStock().filter((i) => i.price > 0 && !ctx.owned.includes(i.id));
    if (pool.length === 0) {
      return { ok: false, error: "Tous les articles d'échoppe sont déjà possédés." };
    }
    const index = Math.floor(rng() * pool.length) % pool.length;
    return { ok: true, kind: "coffre", cost, itemId: pool[index].id };
  }
  if (offerId === "ferveur") {
    if (ctx.fragments < FERVEUR_COST) {
      return { ok: false, error: `Fragments insuffisants (${FERVEUR_COST} requis).` };
    }
    // Une Ferveur active s'empile : la nouvelle durée prolonge l'existante.
    const base = Math.max(ctx.expEndsAt ?? 0, ctx.now);
    return { ok: true, kind: "ferveur", cost: FERVEUR_COST, expEndsAt: base + FERVEUR_MS };
  }
  return { ok: false, error: "Offre inconnue." };
}
