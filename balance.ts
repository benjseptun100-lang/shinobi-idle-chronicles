/**
 * Shinobi - Idle Chronicles :: équilibrage.
 *
 * Outils d'analyse pure pour ajuster le gacha, l'économie du ryō et les
 * courbes de progression. Chaque fonction est déterministe et testable ;
 * le rapport complet sert de référence lors des ajustements d'équilibrage.
 */

import { GACHA, expForLevel, NINJAS, type PlayerState } from "./game.ts";
import { BUILDINGS, NPC_QUESTS, RANKS } from "./rpg.ts";

// ---------------------------------------------------------------------------
// Gacha
// ---------------------------------------------------------------------------

/**
 * Espérance du nombre d'invocations avant un SSR, avec pitié.
 * Sans pitié : 1/p. Avec pitié : la pitié borne la loi géométrique.
 */
export function expectedPullsForSSR(rate = GACHA.SSR_RATE, pity = GACHA.PITY_LIMIT): number {
  const p = Math.min(1, Math.max(0, rate));
  if (p === 0) return pity;
  if (p === 1) return 1;
  // E[min(Geom(p), pity)] = (1 - (1-p)^pity) / p
  return (1 - Math.pow(1 - p, pity)) / p;
}

/** Ryō moyen à investir pour obtenir un SSR (espérance × coût). */
export function expectedRyoForSSR(): number {
  return Math.round(expectedPullsForSSR() * GACHA.COST);
}

/** Nombre d'invocations sans ninja pour obtenir un SR garanti par fragments. */
export function pullsPerFragmentSR(): number {
  return GACHA.FRAGMENTS_PER_PULL / GACHA.FRAGMENTS_PER_MISS;
}

// ---------------------------------------------------------------------------
// Progression et économie
// ---------------------------------------------------------------------------

/** Exp totale pour atteindre un niveau donné, depuis le niveau 1. */
export function cumulativeExpForLevel(target: number): number {
  let total = 0;
  for (let l = 1; l < target; l++) total += expForLevel(l);
  return total;
}

/** Ryō cumulé requis pour monter tous les bâtiments au niveau k. */
export function cumulativeBuildingCost(maxLevelPerBuilding: number): number {
  let total = 0;
  for (const b of BUILDINGS) {
    for (let l = 1; l <= Math.min(maxLevelPerBuilding, b.levels.length - 1); l++) {
      total += b.levels[l].cost;
    }
  }
  return total;
}

/**
 * Durée d'engagement estimée (en heures de jeu hors-ligne actives) pour
 * atteindre un niveau, à rythme donné en exp/heure.
 */
export function hoursToReachLevel(target: number, expPerHour: number): number {
  if (expPerHour <= 0) return Infinity;
  return cumulativeExpForLevel(target) / expPerHour;
}

// ---------------------------------------------------------------------------
// Rapport d'équilibrage
// ---------------------------------------------------------------------------

export interface BalanceReport {
  ssrExpectedPulls: number;
  ssrExpectedRyo: number;
  fragmentSRPer: number;
  expToGenin: number;
  expToKage: number;
  fullVillageCost: number;
  questCount: number;
  rankCount: number;
  /** Incohérences détectées, à corriger avant mise en production. */
  warnings: string[];
}

/** Génère le rapport d'équilibrage complet et signale les incohérences. */
export function balanceReport(): BalanceReport {
  const warnings: string[] = [];
  const ssrExpectedPulls = expectedPullsForSSR();

  if (ssrExpectedPulls < 20 || ssrExpectedPulls > GACHA.PITY_LIMIT) {
    warnings.push(`Espérance SSR incohérente : ${ssrExpectedPulls.toFixed(1)} tirages.`);
  }
  if (GACHA.SR_RATE < GACHA.SSR_RATE) {
    warnings.push("Taux SR inférieur au taux SSR.");
  }
  const genin = RANKS.find((r) => r.id === "genin");
  const kage = RANKS.find((r) => r.id === "kage");
  if (!genin || !kage) warnings.push("Rangs genin ou kage manquants.");
  const questLevels = NPC_QUESTS.map((q) => q.unlockLevel);
  if (questLevels.some((l, i) => i > 0 && l < questLevels[i - 1])) {
    warnings.push("Niveaux de quêtes non croissants.");
  }

  return {
    ssrExpectedPulls: Math.round(ssrExpectedPulls * 10) / 10,
    ssrExpectedRyo: expectedRyoForSSR(),
    fragmentSRPer: pullsPerFragmentSR(),
    expToGenin: cumulativeExpForLevel(genin?.minLevel ?? 5),
    expToKage: cumulativeExpForLevel(kage?.minLevel ?? 40),
    fullVillageCost: cumulativeBuildingCost(99),
    questCount: NPC_QUESTS.length,
    rankCount: RANKS.length,
    warnings,
  };
}

/** Taux de complétion du contenu pour un joueur donné (0 à 1). */
export function contentCompletion(player: PlayerState): number {
  const done = player.ninjas.length / NINJAS.length;
  return Math.min(1, done);
}
