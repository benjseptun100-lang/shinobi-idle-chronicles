/**
 * Shinobi - Idle Chronicles :: quête de guilde hebdomadaire.
 *
 * Module pur : une quête de guilde en rotation chaque semaine (seed =
 * semaine ISO), dont la progression est la contribution du joueur à sa
 * guilde depuis le début de la semaine (snapshot), réclamable une fois
 * par semaine si le joueur est membre d'une guilde.
 */

import type { GuildMembership } from "./guilds.ts";

export interface GuildQuest {
  id: string;
  label: string;
  description: string;
  /** Points de contribution requis cette semaine. */
  amount: number;
  rewards: { exp: number; ryo: number; fragments: number; contribution: number };
}

export const GUILD_QUEST_POOL: GuildQuest[] = [
  {
    id: "gq-300",
    label: "Fidèle de la semaine",
    description: "Contribuez 300 points à votre guilde cette semaine.",
    amount: 300,
    rewards: { exp: 400, ryo: 600, fragments: 20, contribution: 100 },
  },
  {
    id: "gq-800",
    label: "Pilier de la guilde",
    description: "Contribuez 800 points à votre guilde cette semaine.",
    amount: 800,
    rewards: { exp: 1_000, ryo: 1_500, fragments: 50, contribution: 250 },
  },
  {
    id: "gq-1500",
    label: "Légende du clan",
    description: "Contribuez 1 500 points à votre guilde cette semaine.",
    amount: 1_500,
    rewards: { exp: 2_000, ryo: 3_000, fragments: 100, contribution: 500 },
  },
];

/** Clé de semaine ISO « AAAA-Www » (semaine commençant lundi). */
export function weekKeyOf(now = Date.now()): string {
  const d = new Date(now);
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = (date.getUTCDay() + 6) % 7; // lundi = 0
  date.setUTCDate(date.getUTCDate() - dayNum + 3); // jeudi de la semaine courante
  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const week = 1 + Math.round((date.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
  return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/** Quête de guilde de la semaine, en rotation déterministe. */
export function guildQuestFor(now = Date.now()): GuildQuest {
  const m = /(\d+)-W(\d+)/.exec(weekKeyOf(now));
  const seed = m ? Number(m[1]) * 100 + Number(m[2]) : 0;
  return GUILD_QUEST_POOL[Math.abs(seed) % GUILD_QUEST_POOL.length];
}

export interface GuildQuestState {
  weekKey: string;
  /** Contribution du joueur au début de la semaine (snapshot). */
  baseContribution: number;
  /** Récompense de la semaine déjà réclamée. */
  claimed: boolean;
}

export function createGuildQuestState(now = Date.now()): GuildQuestState {
  return { weekKey: weekKeyOf(now), baseContribution: 0, claimed: false };
}

/** Bascule de semaine : nouveau snapshot de contribution, reset de la réclamation. */
export function rollGuildQuest(
  state: GuildQuestState,
  membership: GuildMembership | null,
  now = Date.now()
): GuildQuestState {
  const key = weekKeyOf(now);
  if (state.weekKey === key) return state;
  return {
    weekKey: key,
    baseContribution: membership?.contribution ?? 0,
    claimed: false,
  };
}

/** Progression de la semaine : delta de contribution depuis le snapshot. */
export function guildQuestProgress(
  quest: GuildQuest,
  state: GuildQuestState,
  membership: GuildMembership | null
): number {
  if (!membership) return 0;
  return Math.max(0, Math.min(quest.amount, membership.contribution - state.baseContribution));
}

/** Réclame la récompense hebdomadaire. Pur : lève une erreur sinon. */
export function claimGuildQuest(
  quest: GuildQuest,
  state: GuildQuestState,
  membership: GuildMembership | null,
  now = Date.now()
): GuildQuestState {
  if (!membership) throw new Error("Rejoignez une guilde pour relever la quête.");
  if (state.weekKey !== weekKeyOf(now)) throw new Error("La quête de guilde n'est pas à jour.");
  if (!guildQuestFor(now).id || quest.id !== guildQuestFor(now).id) {
    throw new Error("Quête hors rotation de la semaine.");
  }
  if (state.claimed) throw new Error("Récompense déjà réclamée cette semaine.");
  if (guildQuestProgress(quest, state, membership) < quest.amount) {
    throw new Error("Objectif de guilde incomplet.");
  }
  return { ...state, claimed: true };
}
