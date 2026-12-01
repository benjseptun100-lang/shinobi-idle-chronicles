/**
 * Shinobi - Idle Chronicles :: boss de guilde hebdomadaire.
 *
 * Module pur : un boss en rotation chaque semaine (semaine ISO). Les
 * membres de guilde l'affrontent en remportant des missions (dégâts =
 * 100 + 25 × niveau du joueur) ; quand ses PV tombent à 0, la récompense
 * de guilde est réclamable une fois par semaine.
 */

import type { GuildMembership } from "./guilds.ts";
import { weekKeyOf } from "./guild-quest.ts";
import type { PlayerState } from "./game.ts";

export interface GuildBoss {
  id: string;
  name: string;
  icon: string;
  hpMax: number;
  rewards: { exp: number; ryo: number; fragments: number; contribution: number };
}

export const GUILD_BOSS_POOL: GuildBoss[] = [
  {
    id: "dragon-ember",
    name: "Dragon des Cendres",
    icon: "🐉",
    hpMax: 20_000,
    rewards: { exp: 1_500, ryo: 2_000, fragments: 60, contribution: 300 },
  },
  {
    id: "golem-pierre",
    name: "Golem de Pierre",
    icon: "🗿",
    hpMax: 35_000,
    rewards: { exp: 2_500, ryo: 3_500, fragments: 100, contribution: 500 },
  },
  {
    id: "renard-neuf-queues",
    name: "Renard à Neuf Queues",
    icon: "🦊",
    hpMax: 50_000,
    rewards: { exp: 4_000, ryo: 5_000, fragments: 150, contribution: 800 },
  },
];

/** Boss de la semaine, en rotation déterministe. */
export function guildBossFor(now = Date.now()): GuildBoss {
  const m = /(\d+)-W(\d+)/.exec(weekKeyOf(now));
  const seed = m ? Number(m[1]) * 100 + Number(m[2]) : 0;
  return GUILD_BOSS_POOL[Math.abs(seed) % GUILD_BOSS_POOL.length];
}

/** Dégâts infligés au boss par une victoire de mission. */
export function bossDamagePerVictory(player: PlayerState): number {
  return 100 + player.level * 25;
}

export interface GuildBossState {
  weekKey: string;
  /** PV restantes du boss de la semaine. */
  hp: number;
  defeated: boolean;
  claimed: boolean;
}

export function createGuildBossState(now = Date.now()): GuildBossState {
  return {
    weekKey: weekKeyOf(now),
    hp: guildBossFor(now).hpMax,
    defeated: false,
    claimed: false,
  };
}

/** Bascule de semaine : nouveau boss, PV pleines, récompenses reset. */
export function rollGuildBoss(state: GuildBossState, now = Date.now()): GuildBossState {
  const key = weekKeyOf(now);
  if (state.weekKey === key) return state;
  return {
    weekKey: key,
    hp: guildBossFor(now).hpMax,
    defeated: false,
    claimed: false,
  };
}

/** Inflige des dégâts au boss de la semaine. Pur. */
export function damageGuildBoss(
  state: GuildBossState,
  damage: number,
  now = Date.now()
): GuildBossState {
  const rolled = rollGuildBoss(state, now);
  const hp = Math.max(0, rolled.hp - Math.max(0, Math.floor(damage)));
  return { ...rolled, hp, defeated: hp === 0 };
}

/** Réclame la récompense du boss vaincu. Pur : lève une erreur sinon. */
export function claimGuildBoss(
  state: GuildBossState,
  membership: GuildMembership | null,
  now = Date.now()
): GuildBossState {
  const rolled = rollGuildBoss(state, now);
  if (!membership) throw new Error("Rejoignez une guilde pour affronter le boss.");
  if (rolled.weekKey !== weekKeyOf(now)) throw new Error("Le boss n'est pas à jour.");
  if (!rolled.defeated) throw new Error("Le boss de la semaine n'est pas encore vaincu.");
  if (rolled.claimed) throw new Error("Récompense déjà réclamée cette semaine.");
  return { ...rolled, claimed: true };
}
