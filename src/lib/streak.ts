/**
 * Shinobi - Idle Chronicles :: série de connexion (login streak).
 *
 * Module pur : compte les jours consécutifs de jeu (clé de jour locale)
 * et offre un bonus réclamable une fois par jour, sur un cycle de 7 jours.
 */

import { dateKeyOf } from "./dailies.ts";

export interface StreakReward {
  /** Jour dans le cycle (1 à 7). */
  day: number;
  exp: number;
  ryo: number;
  fragments: number;
}

/** Récompenses du cycle de 7 jours. */
export const STREAK_REWARDS: StreakReward[] = [
  { day: 1, exp: 100, ryo: 100, fragments: 0 },
  { day: 2, exp: 150, ryo: 150, fragments: 0 },
  { day: 3, exp: 200, ryo: 200, fragments: 10 },
  { day: 4, exp: 300, ryo: 300, fragments: 0 },
  { day: 5, exp: 400, ryo: 500, fragments: 20 },
  { day: 6, exp: 600, ryo: 800, fragments: 0 },
  { day: 7, exp: 1_000, ryo: 1_500, fragments: 50 },
];

/** Récompense du jour `count` de la série (cycle de 7). */
export function streakRewardFor(count: number): StreakReward {
  const n = STREAK_REWARDS.length;
  const idx = ((Math.max(1, Math.floor(count)) - 1) % n + n) % n;
  return STREAK_REWARDS[idx];
}

export interface StreakState {
  /** Dernier jour joué (clé « AAAA-MM-JJ »). */
  lastDay: string;
  /** Jours consécutifs (1 le premier jour). */
  count: number;
  /** Jour dont le bonus a déjà été réclamé, ou null. */
  claimedDay: string | null;
}

export function createStreakState(now = Date.now()): StreakState {
  return { lastDay: dateKeyOf(now), count: 1, claimedDay: null };
}

/**
 * Bascule de jour : incrémente la série si hier était joué, sinon la
 * remet à 1. Le bonus du nouveau jour redevient réclamable.
 */
export function rollStreak(state: StreakState, now = Date.now()): StreakState {
  const key = dateKeyOf(now);
  if (state.lastDay === key) return state;
  const yesterday = dateKeyOf(now - 86_400_000);
  const count = state.lastDay === yesterday ? state.count + 1 : 1;
  return { lastDay: key, count, claimedDay: null };
}

/** Vrai si le bonus du jour courant est réclamable. */
export function canClaimStreak(state: StreakState, now = Date.now()): boolean {
  return state.count > 0 && state.claimedDay !== dateKeyOf(now);
}

/** Marque le bonus du jour comme réclamé. Pur : lève une erreur si déjà fait. */
export function claimStreak(state: StreakState, now = Date.now()): StreakState {
  if (state.claimedDay === dateKeyOf(now)) {
    throw new Error("Bonus de connexion déjà réclamé aujourd'hui.");
  }
  return { ...state, claimedDay: dateKeyOf(now) };
}
