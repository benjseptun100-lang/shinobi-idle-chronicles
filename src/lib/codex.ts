/**
 * Shinobi - Idle Chronicles :: codex (collection de ninjas).
 *
 * Module pur : paliers de collection évalués sur les ninjas possédés et leurs
 * grades (ex. « 12 ninjas », « tous les SSR », « 3 ninjas au grade 5 »).
 * Chaque palier se réclame une fois pour ses récompenses (exp, ryō, fragments).
 */

import { NINJAS } from "./game.ts";

export interface CodexContext {
  /** Ids des ninjas possédés. */
  ownedIds: string[];
  /** Grade (étoiles 1 à 5) par ninja possédé. */
  grades: Record<string, number>;
}

export interface CodexMilestone {
  id: string;
  icon: string;
  label: string;
  description: string;
  rewards: { exp: number; ryo: number; fragments: number };
  /** Progression courante et objectif. */
  progress: (ctx: CodexContext) => { current: number; target: number };
  done: (ctx: CodexContext) => boolean;
}

function ownedCount(ctx: CodexContext): number {
  return ctx.ownedIds.length;
}

function ssrOwned(ctx: CodexContext): number {
  return ctx.ownedIds.filter((id) => NINJAS.find((n) => n.id === id)?.rarity === "SSR").length;
}

function maxedCount(ctx: CodexContext): number {
  return ctx.ownedIds.filter((id) => (ctx.grades[id] ?? 1) >= 5).length;
}

export const CODEX_MILESTONES: CodexMilestone[] = [
  {
    id: "c-4",
    icon: "🥉",
    label: "Recrue",
    description: "Recrutez 4 ninjas distincts.",
    rewards: { exp: 200, ryo: 200, fragments: 0 },
    progress: (ctx) => ({ current: ownedCount(ctx), target: 4 }),
    done: (ctx) => ownedCount(ctx) >= 4,
  },
  {
    id: "c-8",
    icon: "🥈",
    label: "Section",
    description: "Recrutez 8 ninjas distincts.",
    rewards: { exp: 500, ryo: 500, fragments: 20 },
    progress: (ctx) => ({ current: ownedCount(ctx), target: 8 }),
    done: (ctx) => ownedCount(ctx) >= 8,
  },
  {
    id: "c-12",
    icon: "🥇",
    label: "Clan",
    description: "Recrutez 12 ninjas distincts.",
    rewards: { exp: 1_000, ryo: 1_000, fragments: 40 },
    progress: (ctx) => ({ current: ownedCount(ctx), target: 12 }),
    done: (ctx) => ownedCount(ctx) >= 12,
  },
  {
    id: "c-16",
    icon: "📖",
    label: "Collection complète",
    description: "Recrutez les 16 ninjas du village.",
    rewards: { exp: 3_000, ryo: 3_000, fragments: 100 },
    progress: (ctx) => ({ current: ownedCount(ctx), target: NINJAS.length }),
    done: (ctx) => ownedCount(ctx) >= NINJAS.length,
  },
  {
    id: "c-ssr-all",
    icon: "🌟",
    label: "Étoiles du village",
    description: "Obtenez tous les ninjas SSR (7).",
    rewards: { exp: 2_000, ryo: 1_000, fragments: 100 },
    progress: (ctx) => ({ current: ssrOwned(ctx), target: NINJAS.filter((n) => n.rarity === "SSR").length }),
    done: (ctx) => ssrOwned(ctx) >= NINJAS.filter((n) => n.rarity === "SSR").length,
  },
  {
    id: "c-g5-3",
    icon: "⭐",
    label: "Maîtres du village",
    description: "Amenez 3 ninjas au grade 5★.",
    rewards: { exp: 1_000, ryo: 0, fragments: 50 },
    progress: (ctx) => ({ current: maxedCount(ctx), target: 3 }),
    done: (ctx) => maxedCount(ctx) >= 3,
  },
  {
    id: "c-g5-5",
    icon: "👑",
    label: "Conseil des cinq",
    description: "Amenez 5 ninjas au grade 5★.",
    rewards: { exp: 2_500, ryo: 1_500, fragments: 100 },
    progress: (ctx) => ({ current: maxedCount(ctx), target: 5 }),
    done: (ctx) => maxedCount(ctx) >= 5,
  },
];

export interface CodexState {
  /** Paliers dont la récompense a été réclamée. */
  claimed: string[];
}

export function createCodexState(): CodexState {
  return { claimed: [] };
}

export interface CodexStatus {
  milestone: CodexMilestone;
  current: number;
  target: number;
  met: boolean;
  claimed: boolean;
}

/** État de tous les paliers pour un contexte donné. */
export function codexStatus(ctx: CodexContext, state: CodexState): CodexStatus[] {
  return CODEX_MILESTONES.map((milestone) => {
    const { current, target } = milestone.progress(ctx);
    return {
      milestone,
      current: Math.min(current, target),
      target,
      met: milestone.done(ctx),
      claimed: state.claimed.includes(milestone.id),
    };
  });
}

/**
 * Réclame la récompense d'un palier atteint. Pur : lève une erreur si le
 * palier est inconnu, non atteint ou déjà réclamé.
 */
export function claimCodex(
  state: CodexState,
  ctx: CodexContext,
  milestoneId: string
): CodexState {
  const m = CODEX_MILESTONES.find((x) => x.id === milestoneId);
  if (!m) throw new Error("Palier de codex inconnu.");
  if (!m.done(ctx)) throw new Error("Palier de codex pas encore atteint.");
  if (state.claimed.includes(milestoneId)) {
    throw new Error("Récompense de codex déjà réclamée.");
  }
  return { ...state, claimed: [...state.claimed, milestoneId] };
}
