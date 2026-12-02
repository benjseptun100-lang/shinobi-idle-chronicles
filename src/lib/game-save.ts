/**
 * Shinobi - Idle Chronicles :: système de sauvegarde.
 *
 * Validation avec zod, persistance localStorage et synchronisation cloud.
 * La sérialisation est versionnée : `migrateState` (game.ts) normalise
 * les anciens formats avant validation.
 */

import { createChronicle, normalizeChronicle, type Chronicle } from "./chronicle.ts";
import { createStoryState, normalizeStoryState, type StoryState } from "./story-chapters.ts";
import { createCraftState, normalizeCraftState, type CraftState } from "./seal-craft.ts";

import { z } from "zod";
import { migrateState, SAVE_VERSION, type PlayerState } from "./game.ts";
import { createDailiesState, dateKeyOf, rollDailies, type DailiesState } from "./dailies.ts";
import {
  createAchievementsState,
  type AchievementsState,
} from "./achievements.ts";
import {
  createGuildQuestState,
  rollGuildQuest,
  weekKeyOf,
  type GuildQuestState,
} from "./guild-quest.ts";
import {
  createGuildBossState,
  guildBossFor,
  rollGuildBoss,
  type GuildBossState,
} from "./guild-boss.ts";
import { createPrestigeState, normalizePrestige, type PrestigeState } from "./prestige.ts";
import {
  createEventQuestState,
  normalizeEventQuest,
  rollEventQuest,
  type EventQuestState,
} from "./events.ts";
import { createStreakState, rollStreak, type StreakState } from "./streak.ts";
import { createCodexState, type CodexState } from "./codex.ts";
import {
  createQuestProgress,
  type QuestProgressState,
} from "./rpg.ts";
import type { BestScores } from "./mini-games.ts";
import type { GuildMembership } from "./guilds.ts";

export const SAVE_KEY = "shinobi-idle-chronicles/save";

// ---------------------------------------------------------------------------
// Schémas zod
// ---------------------------------------------------------------------------

export const playerStateSchema = z.object({
  version: z.number().int().min(SAVE_VERSION),
  pseudo: z.string().min(1).max(24),
  level: z.number().int().min(1),
  exp: z.number().int().min(0),
  ryo: z.number().int().min(0),
  fragments: z.number().int().min(0),
  pity: z.number().int().min(0),
  ninjas: z.array(z.string()),
  team: z.array(z.string()).max(3),
  ninjaGrades: z.record(z.string(), z.number().int().min(1).max(5)),
  ninjaAffinity: z.record(z.string(), z.number().int().min(0)),
  ninjaAwakenings: z.record(z.string(), z.number().int().min(0).max(3)),
  ninjaLevels: z.record(z.string(), z.number().int().min(1).max(30)),
  ninjaExp: z.record(z.string(), z.number().int().min(0)),
  ninjaTalents: z.record(z.string(), z.array(z.string())),
  lastSeenAt: z.number().int().min(0),
});

export const questProgressSchema = z.object({
  completed: z.array(z.string()),
  active: z.record(z.string(), z.number().int().min(0)),
  counters: z.object({
    exp_cumule: z.number(),
    victoires: z.number(),
    invocations: z.number(),
    mini_jeux: z.number(),
    objectifs_evenement: z.number(),
    convergences: z.number(),
  }),
});

export const equipmentStateSchema = z.object({
  owned: z.array(z.string()),
  equipped: z.object({
    arme: z.string().nullable(),
    artefact: z.string().nullable(),
    tenue: z.string().nullable(),
    talisman: z.string().nullable(),
  }),
  levels: z.record(z.string(), z.number().int().min(0).max(5)),
});

export const profileSchema = z.object({
  /** Avatar emoji choisi. */
  avatar: z.string().min(1).max(8),
  /** Couleur d'accent du profil (hexadécimal). */
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  /** Titre affiché, ou null pour le titre par défaut. */
  titleId: z.string().nullable(),
});

export const vipStateSchema = z.object({
  active: z.boolean(),
  since: z.number().min(0).nullable(),
  /** Date de la dernière ouverture du coffre mensuel (ISO), ou null. */
  lastChestAt: z.string().nullable(),
});

export const missionsStateSchema = z.object({
  /** Missions remportées au moins une fois (bonus de première victoire). */
  cleared: z.array(z.string()),
});

export const dailiesStateSchema = z.object({
  /** Clé du jour « AAAA-MM-JJ » auquel se rapporte l'état. */
  dateKey: z.string(),
  /** Compteurs cumulés au début de la journée (snapshot). */
  base: z.record(z.string(), z.number().int().min(0)),
  /** Quêtes du jour déjà réclamées. */
  claimed: z.array(z.string()),
});

export const achievementsStateSchema = z.object({
  /** Succès débloqués. */
  unlocked: z.array(z.string()),
  /** Succès dont la récompense a été réclamée. */
  claimed: z.array(z.string()),
});

export const codexStateSchema = z.object({
  /** Paliers de collection dont la récompense a été réclamée. */
  claimed: z.array(z.string()),
});

export const guildQuestStateSchema = z.object({
  /** Clé de semaine ISO « AAAA-Www ». */
  weekKey: z.string(),
  /** Contribution au début de la semaine (snapshot). */
  baseContribution: z.number().int().min(0),
  /** Récompense hebdomadaire déjà réclamée. */
  claimed: z.boolean(),
});

export const guildBossStateSchema = z.object({
  /** Clé de semaine ISO du boss affronté. */
  weekKey: z.string(),
  /** PV restantes du boss. */
  hp: z.number().int().min(0),
  defeated: z.boolean(),
  claimed: z.boolean(),
});

export const streakStateSchema = z.object({
  /** Dernier jour joué (clé « AAAA-MM-JJ »). */
  lastDay: z.string(),
  /** Jours consécutifs. */
  count: z.number().int().min(0),
  /** Jour du bonus déjà réclamé, ou null. */
  claimedDay: z.string().nullable(),
});

export const eventQuestStateSchema = z.object({
  /** Clé de semaine ISO de l'objectif courant. */
  weekKey: z.string(),
  /** Compteur de victoires au début de la semaine (snapshot). */
  baseVictories: z.number().int().min(0),
  /** Récompense de la semaine déjà réclamée. */
  claimed: z.boolean(),
});

/** Historique des événements : identifiant -> objectifs réclamés. */
export const eventHistorySchema = z.record(z.string(), z.number().int().min(0));

/** Objectifs réclamés par semaine ISO : clé « AAAA-Www » -> réclamations. */
export const eventClaimsByWeekSchema = z.record(z.string(), z.number().int().min(0));

/** Journal de bord de campagne : exploits chroniqués, plafonnés. */
export const chronicleSchema = z.array(
  z.object({
    at: z.number().int().min(0),
    kind: z.enum(["victoire", "eveil", "evenement", "convergence"]),
    text: z.string(),
  })
);

/** Boosters temporaires achetés à la boutique d'échange. */
export const boostersSchema = z.object({
  /** Fin du booster d'expérience des missions (ms), ou null. */
  expEndsAt: z.number().int().min(0).nullable(),
});

/** Quêtes de scénario à chapitres : revendiquées et actives. */
export const storyStateSchema = z.object({
  claimed: z.array(z.string()),
  active: z.record(z.string(), z.number()),
  bossesDefeated: z.array(z.string()),
});

/** Artisanat de sceaux : sceaux gravés par type. */
export const craftStateSchema = z.object({
  seals: z.record(z.string(), z.number().int().min(0)),
});

export const prestigeStateSchema = z.object({
  /** Sceaux du Kage cumulés (Éveil du Kage). */
  seals: z.number().int().min(0),
  /** Éveils déjà accomplis. */
  count: z.number().int().min(0),
});

export const saveSchema = z.object({
  player: playerStateSchema,
  quests: questProgressSchema,
  buildings: z.record(z.string(), z.number().int().min(0)),
  buildingExp: z.record(z.string(), z.number().int().min(0)),
  equipment: equipmentStateSchema,
  vip: vipStateSchema,
  miniGames: z.record(z.string(), z.number()),
  profile: profileSchema,
  guild: z
    .object({
      guildId: z.string(),
      contribution: z.number().int().min(0),
      joinedAt: z.number().int().min(0),
    })
    .nullable(),
  missions: missionsStateSchema,
  dailies: dailiesStateSchema,
  achievements: achievementsStateSchema,
  codex: codexStateSchema,
  guildQuest: guildQuestStateSchema,
  guildBoss: guildBossStateSchema,
  streak: streakStateSchema,
  prestige: prestigeStateSchema,
  eventQuest: eventQuestStateSchema,
  eventHistory: eventHistorySchema,
  eventClaimsByWeek: eventClaimsByWeekSchema,
  chronicle: chronicleSchema,
  boosters: boostersSchema,
  story: storyStateSchema,
  craft: craftStateSchema,
});

export type SaveData = z.infer<typeof saveSchema>;

export interface BuildingState {
  levels: Record<string, number>;
  expInvested: Record<string, number>;
}

export interface VipState {
  active: boolean;
  since: number | null;
  lastChestAt: string | null;
}

/** Boosters temporaires achetés à la boutique d'échange de fragments. */
export interface BoosterState {
  /** Fin du booster d'expérience des missions (ms), ou null. */
  expEndsAt: number | null;
}

export interface PlayerProfile {
  avatar: string;
  color: string;
  titleId: string | null;
}

export interface FullSave {
  player: PlayerState;
  quests: QuestProgressState;
  buildings: BuildingState;
  equipment: {
    owned: string[];
    equipped: { arme: string | null; artefact: string | null; tenue: string | null; talisman: string | null };
    levels: Record<string, number>;
  };
  vip: VipState;
  /** Personnalisation du profil. */
  profile: PlayerProfile;
  /** Records des mini-jeux. */
  miniGames: BestScores;
  /** Adhésion à une guilde, ou null. */
  guild: GuildMembership | null;
  /** Missions remportées au moins une fois. */
  missions: { cleared: string[] };
  /** Quêtes quotidiennes rotatives (jour courant, snapshot, réclamations). */
  dailies: DailiesState;
  /** Succès débloqués / réclamés. */
  achievements: AchievementsState;
  /** Codex : paliers de collection réclamés. */
  codex: CodexState;
  /** Quête de guilde hebdomadaire (semaine ISO, snapshot de contribution). */
  guildQuest: GuildQuestState;
  /** Boss de guilde hebdomadaire (PV, vaincu, réclamé). */
  guildBoss: GuildBossState;
  /** Série de connexion (dernier jour, compte, bonus réclamé). */
  streak: StreakState;
  /** Éveil du Kage : sceaux cumulés et éveils accomplis. */
  prestige: PrestigeState;
  /** Objectif hebdomadaire de l'événement mondial. */
  eventQuest: EventQuestState;
  /** Historique des événements : identifiant -> objectifs réclamés. */
  eventHistory: Record<string, number>;
  /** Objectifs réclamés par semaine ISO (statistiques d'événements). */
  eventClaimsByWeek: Record<string, number>;
  /** Journal de bord de campagne (derniers exploits). */
  chronicle: Chronicle;
  /** Boosters temporaires de la boutique d'échange. */
  boosters: BoosterState;
  /** Quêtes de scénario à chapitres. */
  story: StoryState;
  /** Artisanat de sceaux (prestige secondaire). */
  craft: CraftState;
}

// ---------------------------------------------------------------------------
// État par défaut
// ---------------------------------------------------------------------------

/** État des boosters par défaut : aucun booster actif. */
export function createBoosterState(): BoosterState {
  return { expEndsAt: null };
}

export function createDefaultSave(now = Date.now()): FullSave {
  return {
    player: migrateState(null, now),
    quests: createQuestProgress(),
    buildings: { levels: {}, expInvested: {} },
    equipment: { owned: [], equipped: { arme: null, artefact: null, tenue: null, talisman: null }, levels: {} },
    vip: { active: false, since: null, lastChestAt: null },
    miniGames: {},
    profile: { avatar: "\u{1F977}", color: "#fbbf24", titleId: null },
    guild: null,
    missions: { cleared: [] },
    dailies: createDailiesState(now),
    achievements: createAchievementsState(),
    codex: createCodexState(),
    guildQuest: createGuildQuestState(now),
    guildBoss: createGuildBossState(now),
    streak: createStreakState(now),
    prestige: createPrestigeState(),
    eventQuest: createEventQuestState(now),
    eventHistory: {},
    eventClaimsByWeek: {},
    chronicle: createChronicle(),
    boosters: createBoosterState(),
    story: createStoryState(),
    craft: createCraftState(),
  };
}

// ---------------------------------------------------------------------------
// Sérialisation, persistance, synchronisation
// ---------------------------------------------------------------------------

export function serialize(save: FullSave): string {
  return JSON.stringify({
    player: save.player,
    quests: save.quests,
    buildings: { levels: save.buildings.levels, expInvested: save.buildings.expInvested },
    equipment: save.equipment,
    vip: save.vip,
    miniGames: save.miniGames,
    profile: save.profile,
    guild: save.guild,
    missions: save.missions,
    dailies: save.dailies,
    achievements: save.achievements,
    codex: save.codex,
    guildQuest: save.guildQuest,
    guildBoss: save.guildBoss,
    streak: save.streak,
    prestige: save.prestige,
    eventQuest: save.eventQuest,
    eventHistory: save.eventHistory,
    eventClaimsByWeek: save.eventClaimsByWeek,
    chronicle: save.chronicle,
    boosters: save.boosters,
    story: save.story,
    craft: save.craft,
  });
}

/** Parse et valide une sauvegarde sérialisée ; normalise les anciens formats. */
export function deserialize(raw: string | null, now = Date.now()): FullSave {
  const def = createDefaultSave(now);
  if (!raw) return def;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return def;
  }
  if (typeof parsed !== "object" || parsed === null) return def;
  const candidate = parsed as Record<string, unknown>;

  const player = migrateState(candidate.player ?? candidate, now);

  const questsRaw = (candidate.quests ?? {}) as Record<string, unknown>;
  const quests = createQuestProgress();
  if (Array.isArray(questsRaw.completed)) {
    quests.completed = questsRaw.completed.filter((x): x is string => typeof x === "string");
  }
  if (typeof questsRaw.active === "object" && questsRaw.active !== null) {
    for (const [k, v] of Object.entries(questsRaw.active as Record<string, unknown>)) {
      if (typeof v === "number") quests.active[k] = Math.max(0, Math.floor(v));
    }
  }
  if (typeof questsRaw.counters === "object" && questsRaw.counters !== null) {
    for (const [k, v] of Object.entries(questsRaw.counters as Record<string, unknown>)) {
      if (typeof v === "number" && k in quests.counters) {
        quests.counters[k as keyof QuestProgressState["counters"]] = v;
      }
    }
  }

  const buildingsRaw = (candidate.buildings ?? {}) as Record<string, unknown>;
  const levels: Record<string, number> = {};
  const expInvested: Record<string, number> = {};
  if (typeof buildingsRaw.levels === "object" && buildingsRaw.levels !== null) {
    for (const [k, v] of Object.entries(buildingsRaw.levels as Record<string, unknown>)) {
      if (typeof v === "number") levels[k] = Math.max(0, Math.floor(v));
    }
  }
  if (typeof buildingsRaw.expInvested === "object" && buildingsRaw.expInvested !== null) {
    for (const [k, v] of Object.entries(buildingsRaw.expInvested as Record<string, unknown>)) {
      if (typeof v === "number") expInvested[k] = Math.max(0, Math.floor(v));
    }
  }

  const equipRaw = (candidate.equipment ?? {}) as Record<string, unknown>;
  const equippedRaw = (equipRaw.equipped ?? {}) as Record<string, unknown>;
  const slotOf = (v: unknown): string | null =>
    typeof v === "string" ? v : null;
  const levelsRaw = (equipRaw.levels ?? {}) as Record<string, unknown>;
  const itemLevels: Record<string, number> = {};
  for (const [k, v] of Object.entries(levelsRaw)) {
    if (typeof v === "number" && Number.isFinite(v)) {
      itemLevels[k] = Math.max(0, Math.min(5, Math.floor(v)));
    }
  }
  const equipment = {
    owned: Array.isArray(equipRaw.owned)
      ? equipRaw.owned.filter((x): x is string => typeof x === "string")
      : [],
    equipped: {
      arme: slotOf(equippedRaw.arme),
      artefact: slotOf(equippedRaw.artefact),
      tenue: slotOf(equippedRaw.tenue),
      talisman: slotOf(equippedRaw.talisman),
    },
    levels: itemLevels,
  };

  const vipRaw = (candidate.vip ?? {}) as Record<string, unknown>;
  const vip = {
    active: vipRaw.active === true,
    since: typeof vipRaw.since === "number" ? vipRaw.since : null,
    lastChestAt: typeof vipRaw.lastChestAt === "string" ? vipRaw.lastChestAt : null,
  };

  const profileRaw = (candidate.profile ?? {}) as Record<string, unknown>;
  const HEX = /^#[0-9a-fA-F]{6}$/;
  const profile: PlayerProfile = {
    avatar: typeof profileRaw.avatar === "string" && profileRaw.avatar.trim() ? profileRaw.avatar : "\u{1F977}",
    color: typeof profileRaw.color === "string" && HEX.test(profileRaw.color) ? profileRaw.color : "#fbbf24",
    titleId: typeof profileRaw.titleId === "string" ? profileRaw.titleId : null,
  };

  const miniRaw = (candidate.miniGames ?? {}) as Record<string, unknown>;
  const miniGames: BestScores = {};
  for (const [k, v] of Object.entries(miniRaw)) {
    if (typeof v === "number" && Number.isFinite(v)) miniGames[k] = v;
  }

  const guildRaw = candidate.guild as Record<string, unknown> | null | undefined;
  const guild: GuildMembership | null =
    typeof guildRaw === "object" && guildRaw !== null &&
    typeof guildRaw.guildId === "string" && typeof guildRaw.contribution === "number" &&
    typeof guildRaw.joinedAt === "number"
      ? {
          guildId: guildRaw.guildId,
          contribution: Math.max(0, Math.floor(guildRaw.contribution)),
          joinedAt: guildRaw.joinedAt,
        }
      : null;

  const missionsRaw = (candidate.missions ?? {}) as Record<string, unknown>;
  const missions = {
    cleared: Array.isArray(missionsRaw.cleared)
      ? missionsRaw.cleared.filter((x): x is string => typeof x === "string")
      : [],
  };

  const dailiesRaw = (candidate.dailies ?? {}) as Record<string, unknown>;
  const dailiesBase: Record<string, number> = {};
  if (typeof dailiesRaw.base === "object" && dailiesRaw.base !== null) {
    for (const [k, v] of Object.entries(dailiesRaw.base as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isFinite(v)) dailiesBase[k] = Math.max(0, Math.floor(v));
    }
  }
  const dailiesParsed: DailiesState = {
    dateKey: typeof dailiesRaw.dateKey === "string" ? dailiesRaw.dateKey : dateKeyOf(now),
    base: dailiesBase,
    claimed: Array.isArray(dailiesRaw.claimed)
      ? dailiesRaw.claimed.filter((x): x is string => typeof x === "string")
      : [],
  };
  // Bascule de jour au chargement : nouveau snapshot des compteurs.
  const dailies = rollDailies(dailiesParsed, quests.counters, now);

  const achievementsRaw = (candidate.achievements ?? {}) as Record<string, unknown>;
  const achievements: AchievementsState = {
    unlocked: Array.isArray(achievementsRaw.unlocked)
      ? achievementsRaw.unlocked.filter((x): x is string => typeof x === "string")
      : [],
    claimed: Array.isArray(achievementsRaw.claimed)
      ? achievementsRaw.claimed.filter((x): x is string => typeof x === "string")
      : [],
  };

  const codexRaw = (candidate.codex ?? {}) as Record<string, unknown>;
  const codex: CodexState = {
    claimed: Array.isArray(codexRaw.claimed)
      ? codexRaw.claimed.filter((x): x is string => typeof x === "string")
      : [],
  };

  const gqRaw = (candidate.guildQuest ?? {}) as Record<string, unknown>;
  const guildQuestParsed: GuildQuestState = {
    weekKey: typeof gqRaw.weekKey === "string" ? gqRaw.weekKey : weekKeyOf(now),
    baseContribution:
      typeof gqRaw.baseContribution === "number" && Number.isFinite(gqRaw.baseContribution)
        ? Math.max(0, Math.floor(gqRaw.baseContribution))
        : 0,
    claimed: gqRaw.claimed === true,
  };
  // Bascule de semaine au chargement : nouveau snapshot de contribution.
  const guildQuest = rollGuildQuest(guildQuestParsed, guild, now);

  const bossRaw = (candidate.guildBoss ?? {}) as Record<string, unknown>;
  const guildBossParsed: GuildBossState = {
    weekKey: typeof bossRaw.weekKey === "string" ? bossRaw.weekKey : weekKeyOf(now),
    hp:
      typeof bossRaw.hp === "number" && Number.isFinite(bossRaw.hp)
        ? Math.max(0, Math.floor(bossRaw.hp))
        : guildBossFor(now).hpMax,
    defeated: bossRaw.defeated === true,
    claimed: bossRaw.claimed === true,
  };
  const guildBoss = rollGuildBoss(guildBossParsed, now);

  const streakRaw = (candidate.streak ?? {}) as Record<string, unknown>;
  const streakParsed: StreakState = {
    lastDay: typeof streakRaw.lastDay === "string" ? streakRaw.lastDay : dateKeyOf(now),
    count:
      typeof streakRaw.count === "number" && Number.isFinite(streakRaw.count)
        ? Math.max(0, Math.floor(streakRaw.count))
        : 1,
    claimedDay: typeof streakRaw.claimedDay === "string" ? streakRaw.claimedDay : null,
  };
  const streak = rollStreak(streakParsed, now);

  const prestige = normalizePrestige(candidate.prestige);

  const eventQuestRaw = normalizeEventQuest(candidate.eventQuest, now);
  const eventQuest = rollEventQuest(eventQuestRaw, quests.counters.victoires, now);

  // Historique des événements : identifiant -> objectifs réclamés (entiers positifs).
  const eventHistory: Record<string, number> = {};
  const eventHistoryRaw = (candidate.eventHistory ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(eventHistoryRaw)) {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) {
      eventHistory[k] = Math.floor(v);
    }
  }

  // Journal de bord : entrées valides uniquement, plafonnées.
  const chronicle = normalizeChronicle(candidate.chronicle);
  // Boosters temporaires : fin du booster d'expérience ou null.
  const boostersRaw = (candidate.boosters ?? {}) as { expEndsAt?: unknown };
  const boosters: BoosterState = {
    expEndsAt:
      typeof boostersRaw.expEndsAt === "number" && Number.isFinite(boostersRaw.expEndsAt) && boostersRaw.expEndsAt > 0
        ? Math.floor(boostersRaw.expEndsAt)
        : null,
  };

  // Scénario à chapitres et artisanat de sceaux : états normalisés.
  const story = normalizeStoryState(candidate.story);
  const craft = normalizeCraftState(candidate.craft);

  // Objectifs réclamés par semaine ISO (entiers positifs).
  const eventClaimsByWeek: Record<string, number> = {};
  const claimsByWeekRaw = (candidate.eventClaimsByWeek ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(claimsByWeekRaw)) {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) {
      eventClaimsByWeek[k] = Math.floor(v);
    }
  }

  const save: FullSave = {
    player,
    quests,
    buildings: { levels, expInvested },
    equipment,
    vip,
    miniGames,
    profile,
    guild,
    missions,
    dailies,
    achievements,
    codex,
    guildQuest,
    guildBoss,
    streak,
    prestige,
    eventQuest,
    eventHistory,
    eventClaimsByWeek,
    chronicle,
    boosters,
    story,
    craft,
  };

  // Validation finale : si le schéma rejette, on retombe sur l'état par défaut
  // plutôt que de corrompre la partie avec des valeurs incohérentes.
  const check = saveSchema.safeParse({
    player: { ...save.player, version: Math.max(SAVE_VERSION, save.player.version) },
    quests: save.quests,
    buildings: save.buildings.levels,
    buildingExp: save.buildings.expInvested,
    equipment: save.equipment,
    vip: save.vip,
    miniGames: save.miniGames,
    profile: save.profile,
    guild: save.guild,
    missions: save.missions,
    prestige: save.prestige,
    eventQuest: save.eventQuest,
    eventHistory: save.eventHistory,
    eventClaimsByWeek: save.eventClaimsByWeek,
    chronicle: save.chronicle,
    boosters: save.boosters,
    story: save.story,
    craft: save.craft,
  });
  return check.success ? save : def;
}

/** Écrit la sauvegarde dans localStorage (no-op côté serveur). */
export function persist(save: FullSave): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(SAVE_KEY, serialize(save));
}

/** Charge la sauvegarde depuis localStorage, ou l'état par défaut. */
export function load(now = Date.now()): FullSave {
  if (typeof localStorage === "undefined") return createDefaultSave(now);
  return deserialize(localStorage.getItem(SAVE_KEY), now);
}

// ---------------------------------------------------------------------------
// Synchronisation cloud
// ---------------------------------------------------------------------------

export interface SyncResult {
  ok: boolean;
  /** Message d'erreur lisible, si échec. */
  error?: string;
  /** Sauvegarde distante plus récente, si applicable. */
  remote?: FullSave;
}

export interface SyncOptions {
  endpoint: string;
  /** Jeton d'authentification du joueur. */
  token: string;
  method?: "push" | "pull";
}

/**
 * Synchronise avec le cloud (best effort) : pousse l'état local ou
 * récupère le dernier état distant. Les erreurs réseau n'interrompent
 * jamais le jeu : `ok: false` et le jeu continue sur l'état local.
 */
export async function syncCloud(save: FullSave, opts: SyncOptions): Promise<SyncResult> {
  try {
    if (opts.method === "pull") {
      const res = await fetch(opts.endpoint, {
        headers: { Authorization: `Bearer ${opts.token}` },
      });
      if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
      const body = (await res.json()) as { state?: unknown };
      if (typeof body.state !== "string") return { ok: false, error: "Format distant invalide." };
      return { ok: true, remote: deserialize(body.state) };
    }
    const res = await fetch(opts.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${opts.token}` },
      body: JSON.stringify({ state: serialize(save), savedAt: Date.now() }),
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Erreur réseau." };
  }
}
