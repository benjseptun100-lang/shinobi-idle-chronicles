/**
 * Shinobi - Idle Chronicles :: passe de saison (battle pass).
 *
 * Module pur : une saison dure 28 jours (lancement le lundi 6 janvier 2025,
 * clé « S<n> »). L'XP de saison est l'exp cumulative gagnée pendant la
 * saison (delta du compteur `exp_cumule` depuis le snapshot de début de
 * saison). 30 niveaux, chacun avec une récompense réclamable une fois
 * (exp, ryō, fragments tous les 5 niveaux).
 */

/** Durée d'une saison : 28 jours. */
export const SEASON_LENGTH_MS = 28 * 86_400_000;
/** Lancement des saisons : lundi 6 janvier 2025 (UTC). */
export const SEASON_LAUNCH = Date.UTC(2025, 0, 6);
/** Nombre de niveaux par saison. */
export const SEASON_LEVELS = 30;

export interface SeasonReward {
  exp: number;
  ryo: number;
  fragments: number;
}

/** Piste de récompenses de la saison (30 niveaux). */
export const SEASON_TRACK: SeasonReward[] = Array.from({ length: SEASON_LEVELS }, (_, i) => {
  const level = i + 1;
  return {
    exp: 50 * level,
    ryo: 40 * level,
    fragments: level % 5 === 0 ? 10 * (level / 5) : 0,
  };
});

/** XP de saison cumulée requise pour atteindre le niveau `level` (1..30). */
export function seasonXpForLevel(level: number): number {
  return 150 * (level * (level + 1)) / 2;
}

/** Clé de la saison courante « S<n> ». */
export function seasonKeyOf(now = Date.now()): string {
  const idx = Math.max(0, Math.floor((now - SEASON_LAUNCH) / SEASON_LENGTH_MS));
  return `S${idx}`;
}

/** Instant de fin de la saison courante. */
export function seasonEndsAt(now = Date.now()): number {
  const idx = Math.max(0, Math.floor((now - SEASON_LAUNCH) / SEASON_LENGTH_MS));
  return SEASON_LAUNCH + (idx + 1) * SEASON_LENGTH_MS;
}

export interface SeasonState {
  seasonKey: string;
  /** Compteur `exp_cumule` au début de la saison (snapshot). */
  baseExp: number;
  /** Niveaux dont la récompense a été réclamée. */
  claimed: number[];
}

export function createSeasonState(now = Date.now(), baseExp = 0): SeasonState {
  return { seasonKey: seasonKeyOf(now), baseExp, claimed: [] };
}

/**
 * Bascule de saison : conserve l'état si même saison, sinon repart à zéro
 * avec un nouveau snapshot de l'exp cumulative.
 */
export function rollSeason(state: SeasonState, expCumule: number, now = Date.now()): SeasonState {
  const key = seasonKeyOf(now);
  if (state.seasonKey === key) return state;
  return { seasonKey: key, baseExp: Math.max(0, expCumule), claimed: [] };
}

/** XP de saison gagnée depuis le début de la saison. */
export function seasonXp(state: SeasonState, expCumule: number): number {
  return Math.max(0, expCumule - state.baseExp);
}

/** Niveau de saison atteint pour une XP donnée (0..SEASON_LEVELS). */
export function seasonLevelOf(xp: number): number {
  let level = 0;
  while (level < SEASON_LEVELS && seasonXpForLevel(level + 1) <= xp) level++;
  return level;
}

/** Progression vers le prochain niveau. */
export function seasonProgressOf(xp: number): { level: number; current: number; needed: number } {
  const level = seasonLevelOf(xp);
  const current = xp - seasonXpForLevel(level);
  const needed = level >= SEASON_LEVELS ? 0 : seasonXpForLevel(level + 1) - seasonXpForLevel(level);
  return { level, current, needed };
}

/** Vrai si la récompense du niveau est atteinte et non réclamée. */
export function canClaimSeasonLevel(
  state: SeasonState,
  expCumule: number,
  level: number
): boolean {
  return (
    level >= 1 &&
    level <= seasonLevelOf(seasonXp(state, expCumule)) &&
    !state.claimed.includes(level)
  );
}

/**
 * Réclame la récompense d'un niveau atteint. Pur : lève une erreur si le
 * niveau n'est pas atteint ou déjà réclamé.
 */
export function claimSeasonLevel(
  state: SeasonState,
  expCumule: number,
  level: number
): SeasonState {
  if (level < 1 || level > SEASON_LEVELS) throw new Error("Niveau de saison invalide.");
  if (!canClaimSeasonLevel(state, expCumule, level)) {
    throw new Error("Récompense de saison pas encore atteinte ou déjà réclamée.");
  }
  return { ...state, claimed: [...state.claimed, level] };
}
