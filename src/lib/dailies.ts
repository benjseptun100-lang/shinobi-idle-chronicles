/**
 * Shinobi - Idle Chronicles :: quêtes quotidiennes rotatives.
 *
 * Module pur : 3 quêtes tirées chaque jour dans un pool (rotation
 * déterministe selon la date), progression déduite des compteurs cumulés
 * via un snapshot de début de journée, récompense réclamable une fois
 * par jour et par quête.
 */

import type { QuestProgressState } from "./rpg.ts";

export type DailyCounter = keyof QuestProgressState["counters"];

export interface DailyQuest {
  id: string;
  label: string;
  description: string;
  counter: DailyCounter;
  amount: number;
  rewards: { exp: number; ryo: number; fragments: number };
}

export const DAILY_POOL: DailyQuest[] = [
  { id: "d-exp-500", label: "Étude du jour", description: "Cumulez 500 exp aujourd'hui.", counter: "exp_cumule", amount: 500, rewards: { exp: 150, ryo: 200, fragments: 0 } },
  { id: "d-exp-2000", label: "Marathon", description: "Cumulez 2 000 exp aujourd'hui.", counter: "exp_cumule", amount: 2000, rewards: { exp: 0, ryo: 800, fragments: 20 } },
  { id: "d-vic-3", label: "Combattant", description: "Remportez 3 missions aujourd'hui.", counter: "victoires", amount: 3, rewards: { exp: 300, ryo: 300, fragments: 10 } },
  { id: "d-vic-5", label: "Chasseur de têtes", description: "Remportez 5 missions aujourd'hui.", counter: "victoires", amount: 5, rewards: { exp: 500, ryo: 0, fragments: 50 } },
  { id: "d-inv-2", label: "Collectionneur", description: "Effectuez 2 invocations aujourd'hui.", counter: "invocations", amount: 2, rewards: { exp: 0, ryo: 0, fragments: 30 } },
  { id: "d-inv-5", label: "Invocateur", description: "Effectuez 5 invocations aujourd'hui.", counter: "invocations", amount: 5, rewards: { exp: 400, ryo: 500, fragments: 0 } },
  { id: "d-mini-2", label: "Joueur", description: "Réussissez 2 mini-jeux aujourd'hui.", counter: "mini_jeux", amount: 2, rewards: { exp: 200, ryo: 250, fragments: 0 } },
  { id: "d-mini-4", label: "Virtuose", description: "Réussissez 4 mini-jeux aujourd'hui.", counter: "mini_jeux", amount: 4, rewards: { exp: 600, ryo: 0, fragments: 40 } },
];

/** Clé de jour locale « AAAA-MM-JJ ». */
export function dateKeyOf(now = Date.now()): string {
  const d = new Date(now);
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/** RNG déterministe (mulberry32). */
function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seed de rotation : année × 1000 + jour de l'année. */
function daySeed(now: number): number {
  const d = new Date(now);
  const start = new Date(d.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((now - start.getTime()) / 86_400_000);
  return d.getFullYear() * 1000 + dayOfYear;
}

/** Les 3 quêtes du jour, déterministes pour une date donnée. */
export function dailyQuestsFor(now = Date.now()): DailyQuest[] {
  const rng = seededRng(daySeed(now));
  const pool = [...DAILY_POOL];
  const picked: DailyQuest[] = [];
  while (picked.length < 3 && pool.length > 0) {
    picked.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  return picked;
}

export interface DailiesState {
  dateKey: string;
  /** Compteurs cumulés au début de la journée (snapshot). */
  base: Record<string, number>;
  /** Ids des quêtes du jour déjà réclamées. */
  claimed: string[];
}

export function createDailiesState(now = Date.now()): DailiesState {
  return { dateKey: dateKeyOf(now), base: {}, claimed: [] };
}

/** Bascule de jour : fige un nouveau snapshot et réinitialise les réclamations. */
export function rollDailies(
  dailies: DailiesState,
  counters: QuestProgressState["counters"],
  now = Date.now()
): DailiesState {
  const key = dateKeyOf(now);
  if (dailies.dateKey === key) return dailies;
  return { dateKey: key, base: { ...counters }, claimed: [] };
}

/** Progression du jour pour une quête : delta depuis le snapshot, plafonné. */
export function dailyProgress(
  quest: DailyQuest,
  dailies: DailiesState,
  counters: QuestProgressState["counters"]
): number {
  const base = dailies.base[quest.counter] ?? 0;
  const current = counters[quest.counter] ?? 0;
  return Math.max(0, Math.min(quest.amount, current - base));
}

/** Réclame la récompense du jour. Pur : retourne le nouvel état ou lève une erreur. */
export function claimDaily(
  quest: DailyQuest,
  dailies: DailiesState,
  counters: QuestProgressState["counters"],
  now = Date.now()
): DailiesState {
  if (dailies.dateKey !== dateKeyOf(now)) {
    throw new Error("Les quêtes du jour ne sont pas à jour.");
  }
  if (!dailyQuestsFor(now).some((q) => q.id === quest.id)) {
    throw new Error("Quête hors rotation du jour.");
  }
  if (dailies.claimed.includes(quest.id)) {
    throw new Error("Récompense déjà réclamée aujourd'hui.");
  }
  if (dailyProgress(quest, dailies, counters) < quest.amount) {
    throw new Error("Objectif du jour incomplet.");
  }
  return { ...dailies, claimed: [...dailies.claimed, quest.id] };
}
