/**
 * Shinobi - Idle Chronicles :: succès (achievements).
 *
 * Module pur : catalogue de succès évalués sur le contexte de jeu
 * (joueur, compteurs, missions, records, guilde, VIP), débloqués une
 * fois, réclamés une fois pour leurs récompenses (exp, ryō, fragments).
 */

import { NINJAS, type PlayerState } from "./game.ts";
import { EVENT_POOL } from "./events.ts";
import type { QuestProgressState } from "./rpg.ts";
import type { BestScores } from "./mini-games.ts";
import type { GuildMembership } from "./guilds.ts";

export interface AchievementContext {
  player: PlayerState;
  counters: QuestProgressState["counters"];
  missionsCleared: number;
  miniGames: BestScores;
  guild: GuildMembership | null;
  vipActive: boolean;
  /** Historique des événements : identifiant -> objectifs réclamés. */
  eventHistory: Record<string, number>;
}

export interface Achievement {
  id: string;
  icon: string;
  label: string;
  description: string;
  rewards: { exp: number; ryo: number; fragments: number };
  done: (ctx: AchievementContext) => boolean;
}

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: "level-5",
    icon: "🎓",
    label: "Apprenti",
    description: "Atteignez le niveau 5.",
    rewards: { exp: 200, ryo: 0, fragments: 0 },
    done: (ctx) => ctx.player.level >= 5,
  },
  {
    id: "first-ninja",
    icon: "🥷",
    label: "Premier compagnon",
    description: "Obtenez votre premier ninja.",
    rewards: { exp: 0, ryo: 100, fragments: 0 },
    done: (ctx) => ctx.player.ninjas.length >= 1,
  },
  {
    id: "collector-8",
    icon: "🃏",
    label: "Collectionneur",
    description: "Recrutez 8 ninjas.",
    rewards: { exp: 0, ryo: 300, fragments: 20 },
    done: (ctx) => ctx.player.ninjas.length >= 8,
  },
  {
    id: "first-ssr",
    icon: "🌟",
    label: "Étoile montante",
    description: "Obtenez un ninja SSR.",
    rewards: { exp: 0, ryo: 0, fragments: 50 },
    done: (ctx) =>
      ctx.player.ninjas.some((id) => NINJAS.find((n) => n.id === id)?.rarity === "SSR"),
  },
  {
    id: "star-5",
    icon: "⭐",
    label: "Cinq étoiles",
    description: "Amenez un ninja au grade 5.",
    rewards: { exp: 0, ryo: 0, fragments: 40 },
    done: (ctx) => Object.values(ctx.player.ninjaGrades).some((g) => g >= 5),
  },
  {
    id: "awakened",
    icon: "🔮",
    label: "Éveillé",
    description: "Éveillez un ninja au grade 5 (éveil 1).",
    rewards: { exp: 0, ryo: 0, fragments: 60 },
    done: (ctx) => Object.values(ctx.player.ninjaAwakenings).some((a) => a >= 1),
  },
  {
    id: "transcendent",
    icon: "💠",
    label: "Transcendance",
    description: "Atteignez l'éveil 3 sur un ninja.",
    rewards: { exp: 0, ryo: 0, fragments: 100 },
    done: (ctx) => Object.values(ctx.player.ninjaAwakenings).some((a) => a >= 3),
  },
  {
    id: "victor-10",
    icon: "⚔️",
    label: "Vétéran",
    description: "Remportez 10 missions.",
    rewards: { exp: 0, ryo: 500, fragments: 0 },
    done: (ctx) => ctx.missionsCleared >= 10,
  },
  {
    id: "invoker-20",
    icon: "🎰",
    label: "Invocateur",
    description: "Effectuez 20 invocations au total.",
    rewards: { exp: 0, ryo: 0, fragments: 30 },
    done: (ctx) => ctx.counters.invocations >= 20,
  },
  {
    id: "gamer",
    icon: "🎮",
    label: "Joueur",
    description: "Établissez un record dans un mini-jeu.",
    rewards: { exp: 0, ryo: 150, fragments: 0 },
    done: (ctx) => Object.keys(ctx.miniGames).length >= 1,
  },
  {
    id: "rich-10k",
    icon: "💰",
    label: "Bourse bien remplie",
    description: "Détenez 10 000 ryō en même temps.",
    rewards: { exp: 0, ryo: 0, fragments: 30 },
    done: (ctx) => ctx.player.ryo >= 10_000,
  },
  {
    id: "guildie",
    icon: "🏯",
    label: "Membre de guilde",
    description: "Rejoignez une guilde.",
    rewards: { exp: 0, ryo: 200, fragments: 0 },
    done: (ctx) => ctx.guild !== null,
  },
  {
    id: "vip",
    icon: "👑",
    label: "Shinobi VIP",
    description: "Activez le passe VIP.",
    rewards: { exp: 0, ryo: 500, fragments: 0 },
    done: (ctx) => ctx.vipActive,
  },
  {
    id: "event-first",
    icon: "🎪",
    label: "Au rythme du monde",
    description: "Réclamez la récompense d'un objectif d'événement hebdomadaire.",
    rewards: { exp: 150, ryo: 150, fragments: 10 },
    done: (ctx) => ctx.counters.objectifs_evenement >= 1,
  },
  {
    id: "event-regular",
    icon: "🗓️",
    label: "Fidèle aux rendez-vous",
    description: "Réclamez 5 objectifs d'événement hebdomadaires.",
    rewards: { exp: 400, ryo: 400, fragments: 25 },
    done: (ctx) => ctx.counters.objectifs_evenement >= 5,
  },
  {
    id: "convergence",
    icon: "🌑",
    label: "Sous la Convergence",
    description: "Réclamez un objectif pendant la Convergence du Dernier Jour.",
    rewards: { exp: 600, ryo: 600, fragments: 40 },
    done: (ctx) => ctx.counters.convergences >= 1,
  },
  {
    id: "event-collector",
    icon: "🗺️",
    label: "Grand tour des lunes",
    description: "Réclamez un objectif pour chacun des huit événements.",
    rewards: { exp: 1_000, ryo: 1_000, fragments: 60 },
    done: (ctx) => EVENT_POOL.every((e) => (ctx.eventHistory[e.id] ?? 0) >= 1),
  },
];

export interface AchievementsState {
  /** Succès débloqués (persistés). */
  unlocked: string[];
  /** Succès dont la récompense a été réclamée. */
  claimed: string[];
}

export function createAchievementsState(): AchievementsState {
  return { unlocked: [], claimed: [] };
}

/**
 * Évalue le catalogue et retourne l'état avec les nouveaux succès
 * débloqués ajoutés. Pur et idempotent.
 */
export function evaluateAchievements(
  ctx: AchievementContext,
  state: AchievementsState
): AchievementsState {
  const unlocked = [...state.unlocked];
  for (const a of ACHIEVEMENTS) {
    if (!unlocked.includes(a.id) && a.done(ctx)) unlocked.push(a.id);
  }
  return { ...state, unlocked };
}

/** Réclame la récompense d'un succès débloqué. Pur : lève une erreur sinon. */
export function claimAchievement(
  state: AchievementsState,
  achievementId: string
): AchievementsState {
  const a = ACHIEVEMENTS.find((x) => x.id === achievementId);
  if (!a) throw new Error("Succès inconnu.");
  if (!state.unlocked.includes(achievementId)) {
    throw new Error("Succès pas encore débloqué.");
  }
  if (state.claimed.includes(achievementId)) {
    throw new Error("Récompense déjà réclamée.");
  }
  return { ...state, claimed: [...state.claimed, achievementId] };
}
