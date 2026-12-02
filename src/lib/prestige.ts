/**
 * Shinobi - Idle Chronicles :: Éveil du Kage (prestige).
 *
 * Module pur : au sommet du jeu (niveau 40 et troisième épreuve du Kage
 * remportée), le joueur peut s'éveiller : il repart au niveau 1 mais conserve
 * ninjas, équipement, missions accomplies et succès, et gagne des Sceaux du
 * Kage. Chaque sceau accorde durablement +2 % de statistiques et +5 %
 * d'expérience, ce qui accélère chaque cycle suivant.
 */

import type { PlayerState } from "./game.ts";
import { MISSIONS } from "./combat.ts";

/** Niveau requis pour l'éveil : celui de la dernière épreuve du Kage. */
export const PRESTIGE_LEVEL = 40;

/** Identifiants des épreuves du Kage (comptées pour les sceaux gagnés). */
export const TRIAL_IDS: string[] = MISSIONS.filter((m) => m.id.startsWith("t")).map(
  (m) => m.id
);

export interface PrestigeState {
  /** Sceaux du Kage cumulés : +2 % de statistiques et +5 % d'exp par sceau. */
  seals: number;
  /** Éveils déjà accomplis. */
  count: number;
}

export function createPrestigeState(): PrestigeState {
  return { seals: 0, count: 0 };
}

/** L'éveil exige le niveau du sommet et la victoire sur la dernière épreuve. */
export function canPrestige(player: PlayerState, cleared: string[]): boolean {
  return (
    player.level >= PRESTIGE_LEVEL && cleared.includes(TRIAL_IDS[TRIAL_IDS.length - 1])
  );
}

/** Sceaux gagnés à l'éveil : un sceau, plus un par épreuve du Kage remportée. */
export function sealsForPrestige(cleared: string[]): number {
  return 1 + TRIAL_IDS.filter((id) => cleared.includes(id)).length;
}

/** Bonus de statistiques en pourcentage : +2 % par sceau. */
export function prestigeStatBonusPct(seals: number): number {
  return Math.max(0, Math.floor(seals)) * 2;
}

/** Bonus d'expérience en pourcentage : +5 % par sceau. */
export function prestigeExpBonusPct(seals: number): number {
  return Math.max(0, Math.floor(seals)) * 5;
}

/** Multiplicateur de statistiques appliqué par `computeStats`. */
export function prestigeStatMultiplier(seals: number): number {
  return 1 + prestigeStatBonusPct(seals) / 100;
}

/** Multiplicateur d'expérience appliqué par `gainExp`. */
export function prestigeExpMultiplier(seals: number): number {
  return 1 + prestigeExpBonusPct(seals) / 100;
}

/** Normalise un état de prestige lu d'une sauvegarde (formats anciens). */
export function normalizePrestige(raw: unknown): PrestigeState {
  const r = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const int = (v: unknown): number =>
    typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
  return { seals: int(r.seals), count: int(r.count) };
}
