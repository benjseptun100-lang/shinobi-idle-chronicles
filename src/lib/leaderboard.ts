/**
 * Shinobi - Idle Chronicles :: classement global.
 *
 * Module pur : calcul du score de puissance d'un joueur, fusion dans le
 * classement global (mode démo avec les rivaux embarqués, serveur en
 * production via /api/leaderboard), validation des DTO serveur.
 */

import { findNinja, type PlayerState } from "./game.ts";
import {
  awakeningsOf,
  effectiveNinja,
  ninjaLevelOf,
  talentBonusOf,
} from "./ninja-progression.ts";

// ---------------------------------------------------------------------------
// Score de puissance
// ---------------------------------------------------------------------------

export interface PowerBreakdown {
  /** Niveau du joueur x 100. */
  levelScore: number;
  /** Puissance de la collection (ATQ + PV effectifs / 10). */
  collectionScore: number;
  /** Missions accomplies x 150. */
  missionScore: number;
  /** Ryō possédés / 10. */
  economyScore: number;
  total: number;
}

/**
 * Score de puissance : agrège le niveau, la puissance effective de la
 * collection (grades et affinités compris), les missions accomplies et
 * l'économie. Sert de référence unique au classement global.
 */
export function computePowerScore(
  player: PlayerState,
  clearedMissions: number
): PowerBreakdown {
  const levelScore = player.level * 100;
  let collectionScore = 0;
  for (const id of player.ninjas) {
    const n = findNinja(id);
    if (!n) continue;
    const eff = effectiveNinja(
      n,
      player.ninjaGrades[id] ?? 1,
      player.ninjaAffinity[id] ?? 0,
      awakeningsOf(player, id),
      ninjaLevelOf(player, id),
      talentBonusOf(player, id)
    );
    collectionScore += Math.floor((eff.atk * 3 + eff.hp) / 10);
  }
  const missionScore = clearedMissions * 150;
  const economyScore = Math.floor(player.ryo / 10);
  return {
    levelScore,
    collectionScore,
    missionScore,
    economyScore,
    total: levelScore + collectionScore + missionScore + economyScore,
  };
}

// ---------------------------------------------------------------------------
// Classement global
// ---------------------------------------------------------------------------

export interface LeaderboardEntry {
  pseudo: string;
  level: number;
  power: number;
  /** Tag de guilde, si le joueur en affiche une. */
  guildTag: string | null;
  /** Marqueur local : l'entrée représente le joueur courant. */
  isSelf?: boolean;
}

/** Rivaux de référence du mode démo (serveur en production). */
export const SAMPLE_LEADERBOARD: LeaderboardEntry[] = [
  { pseudo: "Shinra no Kage", level: 41, power: 18_400, guildTag: "SKU" },
  { pseudo: "Ayame du Vent", level: 36, power: 15_250, guildTag: "VNT" },
  { pseudo: "Gorō l'Ours", level: 33, power: 13_100, guildTag: "SKU" },
  { pseudo: "Rin des Flammes", level: 29, power: 11_050, guildTag: "FSC" },
  { pseudo: "Jūrō le Sage", level: 26, power: 9_320, guildTag: "PAP" },
  { pseudo: "Denbeï le Rusé", level: 21, power: 7_140, guildTag: null },
  { pseudo: "Kuma le Taciturne", level: 17, power: 5_480, guildTag: "VNT" },
  { pseudo: "Sora l'Apprentie", level: 12, power: 3_690, guildTag: "FSC" },
];

export interface LeaderboardView {
  /** Entrées triées par puissance décroissante. */
  entries: LeaderboardEntry[];
  /** Rang du joueur courant (1 = premier). */
  selfRank: number;
}

/**
 * Fusionne l'entrée du joueur courant dans le classement et calcule son
 * rang. Les égalités de puissance tranchent par niveau, puis
 * alphabétiquement, pour un ordre déterministe et testable.
 */
export function mergeIntoLeaderboard(
  rivals: LeaderboardEntry[],
  self: LeaderboardEntry
): LeaderboardView {
  const entries = [...rivals, { ...self, isSelf: true }].sort((a, b) => {
    if (b.power !== a.power) return b.power - a.power;
    if (b.level !== a.level) return b.level - a.level;
    return a.pseudo.localeCompare(b.pseudo, "fr");
  });
  return {
    entries,
    selfRank: entries.findIndex((e) => e.isSelf) + 1,
  };
}

/** Paliers de score affichés dans l'interface (division du joueur). */
export const POWER_TIERS = [
  { id: "league-bronze", label: "Ligue Bronze", minPower: 0 },
  { id: "league-argent", label: "Ligue Argent", minPower: 5_000 },
  { id: "league-or", label: "Ligue Or", minPower: 10_000 },
  { id: "league-diamant", label: "Ligue Diamant", minPower: 15_000 },
  { id: "league-legende", label: "Ligue Légende", minPower: 20_000 },
] as const;

export function powerTier(power: number): { id: string; label: string; minPower: number } {
  let current = POWER_TIERS[0];
  for (const t of POWER_TIERS) if (power >= t.minPower) current = t;
  return current;
}

// ---------------------------------------------------------------------------
// DTO serveur
// ---------------------------------------------------------------------------

export interface ServerLeaderboardDto {
  updatedAt: number;
  entries: Array<{ pseudo: string; level: number; power: number; guildTag: string | null }>;
}

/** Valide un DTO de classement reçu du serveur. */
export function validateLeaderboardDto(dto: unknown): { ok: boolean; error?: string } {
  if (typeof dto !== "object" || dto === null) return { ok: false, error: "Corps invalide." };
  const d = dto as Partial<ServerLeaderboardDto>;
  if (typeof d.updatedAt !== "number" || !Number.isFinite(d.updatedAt)) {
    return { ok: false, error: "Horodatage invalide." };
  }
  if (!Array.isArray(d.entries)) return { ok: false, error: "Liste des entrées invalide." };
  for (const e of d.entries) {
    if (typeof e !== "object" || e === null) return { ok: false, error: "Entrée invalide." };
    const entry = e as Partial<LeaderboardEntry>;
    if (
      typeof entry.pseudo !== "string" ||
      !entry.pseudo.trim() ||
      typeof entry.level !== "number" ||
      typeof entry.power !== "number" ||
      (entry.guildTag !== null && typeof entry.guildTag !== "string")
    ) {
      return { ok: false, error: "Champs d'entrée invalides." };
    }
  }
  return { ok: true };
}

/** Convertit un DTO serveur en entrées de domaine. */
export function toDomainEntries(dto: ServerLeaderboardDto): LeaderboardEntry[] {
  return dto.entries.map((e) => ({
    pseudo: e.pseudo,
    level: e.level,
    power: e.power,
    guildTag: e.guildTag,
  }));
}
