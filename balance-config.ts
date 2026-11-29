/**
 * Shinobi - Idle Chronicles :: équilibrage paramétrable du gacha.
 *
 * Permet d'ajuster les taux d'invocation sans toucher au moteur :
 * un préréglage produit une configuration `GachaConfig` validée par le
 * module d'équilibrage, et le moteur l'accepte en paramètre optionnel.
 */

import { GACHA } from "./game.ts";
import { expectedPullsForSSR } from "./balance.ts";

export interface GachaConfig {
  ssrRate: number;
  srRate: number;
  cost: number;
  pityLimit: number;
  fragmentsPerPull: number;
  fragmentsPerMiss: number;
}

export type BalancePreset = "standard" | "generieux" | "difficile";

export const BALANCE_PRESETS: Record<BalancePreset, GachaConfig> = {
  standard: {
    ssrRate: GACHA.SSR_RATE,
    srRate: GACHA.SR_RATE,
    cost: GACHA.COST,
    pityLimit: GACHA.PITY_LIMIT,
    fragmentsPerPull: GACHA.FRAGMENTS_PER_PULL,
    fragmentsPerMiss: GACHA.FRAGMENTS_PER_MISS,
  },
  genereux: {
    ssrRate: 0.05,
    srRate: 0.35,
    cost: 400,
    pityLimit: 40,
    fragmentsPerPull: 80,
    fragmentsPerMiss: 15,
  },
  difficile: {
    ssrRate: 0.02,
    srRate: 0.2,
    cost: 650,
    pityLimit: 80,
    fragmentsPerPull: 120,
    fragmentsPerMiss: 8,
  },
};

export function presetConfig(preset: BalancePreset): GachaConfig {
  return { ...BALANCE_PRESETS[preset] };
}

// ---------------------------------------------------------------------------
// Validation d'une configuration personnalisée
// ---------------------------------------------------------------------------

export type BalanceWarning = string;

/** Vérifie la cohérence d'une configuration de gacha. */
export function validateGachaConfig(config: GachaConfig): BalanceWarning[] {
  const warnings: BalanceWarning[] = [];
  const { ssrRate, srRate, cost, pityLimit, fragmentsPerPull, fragmentsPerMiss } = config;

  if (ssrRate <= 0 || ssrRate >= 1) warnings.push("Taux SSR hors ]0, 1[.");
  if (srRate <= 0 || ssrRate + srRate >= 1) warnings.push("Taux SR invalide (SSR + SR >= 1).");
  if (cost <= 0) warnings.push("Coût d'invocation négatif ou nul.");
  if (pityLimit < 2) warnings.push("Pitié trop courte (minimum 2).");
  if (pityLimit > 200) warnings.push("Pitié trop longue (maximum 200).");
  if (fragmentsPerPull <= fragmentsPerMiss) {
    warnings.push("Un seul échec suffirait à un SR garanti par fragments.");
  }
  const expected = expectedPullsForSSR(ssrRate, pityLimit);
  if (expected < 10) warnings.push("Espérance SSR trop basse (< 10 tirages).");
  if (expected > pityLimit) warnings.push("Espérance SSR au-delà de la pitié.");
  return warnings;
}

/** Applique un préréglage après validation ; lève si incohérent. */
export function checkedPreset(preset: BalancePreset): GachaConfig {
  const config = presetConfig(preset);
  const warnings = validateGachaConfig(config);
  if (warnings.length > 0) {
    throw new Error(`Préréglage « ${preset} » incohérent : ${warnings.join(" ")}`);
  }
  return config;
}
