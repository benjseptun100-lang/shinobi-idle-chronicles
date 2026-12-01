/**
 * Shinobi - Idle Chronicles :: progression des ninjas.
 *
 * Module pur : grades (étoiles 1 à 5) et évolution, rang d'affinité
 * (E à S) nourri par les exploits, statistiques effectives intégrant
 * grade et affinité, et synergie de groupe actif.
 */

import type { Ninja, PlayerState } from "./game.ts";

// ---------------------------------------------------------------------------
// Grades et évolution
// ---------------------------------------------------------------------------

export const MAX_GRADE = 5;
/** Nombre d'éveils possibles au-delà du grade maximum. */
export const MAX_AWAKENINGS = 3;

export interface EvolutionCost {
  fragments: number;
  ryo: number;
}

/** Coût du passage au grade supérieur, croissant avec le grade actuel. */
export function evolutionCost(grade: number): EvolutionCost {
  if (grade < 1 || grade >= MAX_GRADE) {
    throw new Error(`Évolution impossible au grade ${grade}.`);
  }
  return {
    fragments: 50 * grade,
    ryo: 500 * grade * grade,
  };
}

export function canEvolve(grade: number): boolean {
  return grade >= 1 && grade < MAX_GRADE;
}

/** Coût d'un éveil (grade maximum requis), croissant avec le rang d'éveil. */
export function awakeningCost(awakenings: number): EvolutionCost {
  if (awakenings < 0 || awakenings >= MAX_AWAKENINGS) {
    throw new Error(`Éveil impossible au rang ${awakenings}.`);
  }
  return {
    fragments: 300 * (awakenings + 1),
    ryo: 20_000 * (awakenings + 1) * (awakenings + 1),
  };
}

export function canAwaken(awakenings: number): boolean {
  return awakenings >= 0 && awakenings < MAX_AWAKENINGS;
}

/** Multiplicateur de statistiques par éveil : +10 % par éveil. */
export function awakenMultiplier(awakenings: number): number {
  return 1 + 0.1 * Math.max(0, Math.min(MAX_AWAKENINGS, awakenings));
}

// ---------------------------------------------------------------------------
// Niveaux des ninjas (exp gagnée en mission, +2 % de stats par niveau)
// ---------------------------------------------------------------------------

export const MAX_NINJA_LEVEL = 30;

/** Exp nécessaire pour passer du niveau de ninja `level` à `level + 1`. */
export function expForNinjaLevel(level: number): number {
  return 60 + level * level * 5;
}

/** Multiplicateur de statistiques par niveau de ninja : +2 % par niveau. */
export function levelMultiplier(level: number): number {
  const lv = Math.max(1, Math.min(MAX_NINJA_LEVEL, level));
  return 1 + 0.02 * (lv - 1);
}

/** Exp offerte à chaque membre du groupe à chaque victoire de mission. */
export const NINJA_EXP_PER_MISSION = 30;

// ---------------------------------------------------------------------------
// Entraînement au dojo : séances payantes en ryō, exp pour le groupe actif
// ---------------------------------------------------------------------------

/** Coût en ryō d'une séance d'entraînement au dojo. */
export const TRAINING_COST_PER_SESSION = 200;
/** Exp de ninja offerte par séance à chaque membre du groupe actif. */
export const TRAINING_NINJA_EXP_PER_SESSION = 75;

/** Coût total de `sessions` séances d'entraînement. */
export function dojoTrainingCost(sessions: number): number {
  return TRAINING_COST_PER_SESSION * Math.max(1, Math.floor(sessions));
}

/**
 * Entraîne le groupe actif au dojo : consomme des ryō et offre de l'exp
 * de ninja à chaque membre. Pur : retourne un nouvel état ou lève une erreur.
 */
export function trainTeamNinjas(state: PlayerState, sessions: number): PlayerState {
  const n = Math.max(1, Math.floor(sessions));
  const cost = dojoTrainingCost(n);
  if (state.team.length === 0) {
    throw new Error("Groupe actif vide : ajoutez un ninja.");
  }
  if (state.ryo < cost) {
    throw new Error(`Ryō insuffisants : ${cost} requis.`);
  }
  let next: PlayerState = { ...state, ryo: state.ryo - cost };
  for (const id of next.team) {
    next = gainNinjaExp(next, id, n * TRAINING_NINJA_EXP_PER_SESSION).state;
  }
  return next;
}

// ---------------------------------------------------------------------------
// Talents des ninjas (achetés en fragments, bonus permanents cumulatifs)
// ---------------------------------------------------------------------------

/** Bonus multiplicatifs additifs d'un talent (0 = aucun). */
export interface TalentBonus {
  atk: number;
  hp: number;
  chakra: number;
  dmg: number;
}

export const NO_TALENT_BONUS: TalentBonus = { atk: 0, hp: 0, chakra: 0, dmg: 0 };

export interface Talent {
  id: string;
  icon: string;
  label: string;
  description: string;
  /** Coût en fragments d'invocation. */
  cost: number;
  bonus: Partial<TalentBonus>;
}

export const TALENTS: Talent[] = [
  { id: "fer", icon: "⚔️", label: "Voie du fer", description: "+8 % d'attaque", cost: 25, bonus: { atk: 0.08 } },
  { id: "pierre", icon: "🪨", label: "Peau de pierre", description: "+8 % de PV", cost: 25, bonus: { hp: 0.08 } },
  { id: "chakra", icon: "🔷", label: "Chakra profond", description: "+8 % de chakra max", cost: 50, bonus: { chakra: 0.08 } },
  { id: "jutsu", icon: "🌀", label: "Jutsu affûté", description: "+10 % de dégâts", cost: 100, bonus: { dmg: 0.1 } },
  { id: "kage", icon: "👑", label: "Voie du Kage", description: "+10 % ATQ et +10 % PV", cost: 400, bonus: { atk: 0.1, hp: 0.1 } },
];

/** Talents débloqués d'un ninja (liste vide par défaut). */
export function talentsOf(state: PlayerState, ninjaId: string): string[] {
  return state.ninjaTalents[ninjaId] ?? [];
}

/** Bonus cumulé des talents débloqués d'un ninja. */
export function talentBonusOf(state: PlayerState, ninjaId: string): TalentBonus {
  const bonus: TalentBonus = { ...NO_TALENT_BONUS };
  for (const id of talentsOf(state, ninjaId)) {
    const t = TALENTS.find((x) => x.id === id);
    if (!t) continue;
    bonus.atk += t.bonus.atk ?? 0;
    bonus.hp += t.bonus.hp ?? 0;
    bonus.chakra += t.bonus.chakra ?? 0;
    bonus.dmg += t.bonus.dmg ?? 0;
  }
  return bonus;
}

/**
 * Débloque un talent pour un ninja possédé : consomme des fragments.
 * Pur : retourne un nouvel état ou lève une erreur explicite.
 */
export function unlockTalent(
  state: PlayerState,
  ninjaId: string,
  talentId: string
): PlayerState {
  if (!state.ninjas.includes(ninjaId)) {
    throw new Error("Ninja non possédé.");
  }
  const talent = TALENTS.find((t) => t.id === talentId);
  if (!talent) {
    throw new Error("Talent inconnu.");
  }
  if (talentsOf(state, ninjaId).includes(talentId)) {
    throw new Error("Talent déjà débloqué.");
  }
  if (state.fragments < talent.cost) {
    throw new Error(`Fragments insuffisants : ${talent.cost} requis.`);
  }
  return {
    ...state,
    fragments: state.fragments - talent.cost,
    ninjaTalents: {
      ...state.ninjaTalents,
      [ninjaId]: [...talentsOf(state, ninjaId), talentId],
    },
  };
}

/** Multiplicateur de statistiques par grade : +15 % par étoile au-delà de 1. */
export function gradeMultiplier(grade: number): number {
  return 1 + (Math.max(1, Math.min(MAX_GRADE, grade)) - 1) * 0.15;
}

// ---------------------------------------------------------------------------
// Rang d'affinité (lien entre le shinobi et chacun de ses ninjas)
// ---------------------------------------------------------------------------

export interface AffinityRank {
  id: "E" | "D" | "C" | "B" | "A" | "S";
  /** Points d'affinité requis. */
  min: number;
  color: string;
}

export const AFFINITY_RANKS: AffinityRank[] = [
  { id: "E", min: 0, color: "#9ca3af" },
  { id: "D", min: 100, color: "#60a5fa" },
  { id: "C", min: 300, color: "#34d399" },
  { id: "B", min: 700, color: "#a78bfa" },
  { id: "A", min: 1400, color: "#f472b6" },
  { id: "S", min: 2500, color: "#fbbf24" },
];

export function affinityRankFor(points: number): AffinityRank {
  let current = AFFINITY_RANKS[0];
  for (const r of AFFINITY_RANKS) if (points >= r.min) current = r;
  return current;
}

export function nextAffinityRank(points: number): AffinityRank | null {
  return AFFINITY_RANKS.find((r) => r.min > points) ?? null;
}

/** Bonus d'affinité : +2 % de dégâts par rang, jusqu'à +10 % au rang S. */
export function affinityBonus(points: number): number {
  const index = AFFINITY_RANKS.indexOf(affinityRankFor(points));
  return 1 + index * 0.02;
}

/** Gain d'affinité pour le ninja de tête lors d'une victoire de mission. */
export const AFFINITY_PER_MISSION = 40;
/** Gain d'affinité pour le ninja de tête après un mini-jeu réussi. */
export const AFFINITY_PER_MINI_GAME = 10;
/** Gain d'affinité avec le ninja à chaque évolution ou éveil. */
export const AFFINITY_PER_EVOLUTION = 25;

/** Événement d'évolution/éveil consommé par l'interface pour le bandeau. */
export interface EvolutionEvent {
  ninjaId: string;
  kind: "evolution" | "eveil";
  grade: number;
  awakenings: number;
  affinityGained: number;
}

// ---------------------------------------------------------------------------
// Statistiques effectives : grade et affinité appliqués
// ---------------------------------------------------------------------------

export interface EffectiveNinja {
  atk: number;
  hp: number;
  chakraMax: number;
  /** Multiplicateur de dégâts total (grade x affinité). */
  damageMultiplier: number;
}

/**
 * Statistiques effectives d'un ninja : valeurs du catalogue multipliées
 * par le multiplicateur de grade ; l'affinité ajoute un bonus de dégâts.
 */
export function effectiveNinja(
  ninja: Ninja,
  grade = 1,
  affinityPoints = 0,
  awakenings = 0,
  level = 1,
  talents: TalentBonus = NO_TALENT_BONUS
): EffectiveNinja {
  const g =
    gradeMultiplier(grade) * awakenMultiplier(awakenings) * levelMultiplier(level);
  return {
    atk: Math.floor(ninja.atk * g * (1 + talents.atk)),
    hp: Math.floor(ninja.hp * g * (1 + talents.hp)),
    chakraMax: Math.floor(ninja.chakraMax * g * (1 + talents.chakra)),
    damageMultiplier: g * affinityBonus(affinityPoints) * (1 + talents.dmg),
  };
}

export interface StatSourceBreakdown {
  label: string;
  /** Multiplicateur sur les stats de base (atk/pv/chakra) ; 1 = aucun effet. */
  mult: number;
  /** Bonus de dégâts en fraction (affinité, talents). */
  dmgBonus: number;
  atkBonus: number;
  hpBonus: number;
  chakraBonus: number;
}

export interface StatBreakdown {
  base: { atk: number; hp: number; chakraMax: number };
  sources: StatSourceBreakdown[];
  total: EffectiveNinja;
}

/**
 * Détail des sources de statistiques d'un ninja : chaque ligne indique le
 * multiplicateur (grade, éveil, niveau) ou le bonus de dégâts (affinité,
 * talents) appliqué aux valeurs de base du catalogue.
 */
export function statBreakdown(
  ninja: Ninja,
  grade = 1,
  affinityPoints = 0,
  awakenings = 0,
  level = 1,
  talents: TalentBonus = NO_TALENT_BONUS
): StatBreakdown {
  const zero = { dmgBonus: 0, atkBonus: 0, hpBonus: 0, chakraBonus: 0 };
  return {
    base: { atk: ninja.atk, hp: ninja.hp, chakraMax: ninja.chakraMax },
    sources: [
      { label: `Grade ${grade}★`, mult: gradeMultiplier(grade), ...zero },
      { label: `Éveil ×${awakenings}`, mult: awakenMultiplier(awakenings), ...zero },
      { label: `Niveau ${level}`, mult: levelMultiplier(level), ...zero },
      { label: "Affinité", mult: 1, ...zero, dmgBonus: affinityBonus(affinityPoints) - 1 },
      {
        label: "Talents",
        mult: 1,
        dmgBonus: talents.dmg,
        atkBonus: talents.atk,
        hpBonus: talents.hp,
        chakraBonus: talents.chakra,
      },
    ],
    total: effectiveNinja(ninja, grade, affinityPoints, awakenings, level, talents),
  };
}

// ---------------------------------------------------------------------------
// Groupe actif : composition et synergie
// ---------------------------------------------------------------------------

export interface TeamSynergy {
  /** Éléments distincts représentés dans le groupe. */
  distinctElements: number;
  /** Multiplicateur d'attaque du groupe. */
  atkMultiplier: number;
  /** Multiplicateur de points de vie du joueur. */
  hpMultiplier: number;
}

/**
 * Synergie du groupe actif : +4 % d'attaque par élément distinct et
 * +3 % de points de vie par membre. Un groupe mono-élément reste jouable
 * mais un groupe varié est plus fort.
 */
export function teamSynergy(team: string[], ninjas: readonly Ninja[]): TeamSynergy {
  const owned = team
    .map((id) => ninjas.find((n) => n.id === id))
    .filter((n): n is Ninja => n !== undefined);
  const distinctElements = new Set(owned.map((n) => n.element)).size;
  return {
    distinctElements,
    atkMultiplier: 1 + 0.04 * distinctElements,
    hpMultiplier: 1 + 0.03 * owned.length,
  };
}

/** Grade d'un ninja possédé (1 par défaut). */
export function gradeOf(state: PlayerState, ninjaId: string): number {
  return Math.max(1, Math.min(MAX_GRADE, state.ninjaGrades[ninjaId] ?? 1));
}

/** Points d'affinité cumulés avec un ninja (0 par défaut). */
export function affinityOf(state: PlayerState, ninjaId: string): number {
  return Math.max(0, state.ninjaAffinity[ninjaId] ?? 0);
}

/** Rang d'éveil d'un ninja possédé (0 par défaut). */
export function awakeningsOf(state: PlayerState, ninjaId: string): number {
  return Math.max(0, Math.min(MAX_AWAKENINGS, state.ninjaAwakenings[ninjaId] ?? 0));
}

/** Niveau d'un ninja possédé (1 par défaut). */
export function ninjaLevelOf(state: PlayerState, ninjaId: string): number {
  return Math.max(1, Math.min(MAX_NINJA_LEVEL, state.ninjaLevels[ninjaId] ?? 1));
}

/** Exp cumulée d'un ninja possédé (0 par défaut). */
export function ninjaExpOf(state: PlayerState, ninjaId: string): number {
  return Math.max(0, state.ninjaExp[ninjaId] ?? 0);
}

export interface NinjaExpResult {
  state: PlayerState;
  levelsGained: number;
}

/**
 * Ajoute de l'exp à un ninja possédé et applique les montées de niveau
 * en cascade (plafond `MAX_NINJA_LEVEL`). Pur.
 */
export function gainNinjaExp(
  state: PlayerState,
  ninjaId: string,
  amount: number
): NinjaExpResult {
  if (!state.ninjas.includes(ninjaId) || amount <= 0) {
    return { state, levelsGained: 0 };
  }
  let level = ninjaLevelOf(state, ninjaId);
  let exp = ninjaExpOf(state, ninjaId) + Math.floor(amount);
  let levelsGained = 0;
  let need = expForNinjaLevel(level);
  while (level < MAX_NINJA_LEVEL && exp >= need) {
    exp -= need;
    level += 1;
    levelsGained += 1;
    need = expForNinjaLevel(level);
  }
  if (level >= MAX_NINJA_LEVEL) exp = 0;
  return {
    state: {
      ...state,
      ninjaLevels: { ...state.ninjaLevels, [ninjaId]: level },
      ninjaExp: { ...state.ninjaExp, [ninjaId]: exp },
    },
    levelsGained,
  };
}

/**
 * Fait évoluer un ninja possédé : consomme fragments et ryō, incrémente
 * le grade et renforce l'affinité. Pur : retourne un nouvel état ou lève
 * une erreur explicite.
 */
export function evolveNinja(state: PlayerState, ninjaId: string): PlayerState {
  if (!state.ninjas.includes(ninjaId)) {
    throw new Error("Ninja non possédé.");
  }
  const grade = gradeOf(state, ninjaId);
  if (!canEvolve(grade)) {
    throw new Error("Grade maximum atteint.");
  }
  const cost = evolutionCost(grade);
  if (state.fragments < cost.fragments) {
    throw new Error(`Fragments insuffisants : ${cost.fragments} requis.`);
  }
  if (state.ryo < cost.ryo) {
    throw new Error(`Ryō insuffisants : ${cost.ryo} requis.`);
  }
  const evolved: PlayerState = {
    ...state,
    fragments: state.fragments - cost.fragments,
    ryo: state.ryo - cost.ryo,
    ninjaGrades: { ...state.ninjaGrades, [ninjaId]: grade + 1 },
  };
  // Le lien avec le ninja se renforce à chaque évolution.
  return addAffinityPoints(evolved, ninjaId, AFFINITY_PER_EVOLUTION);
}

/**
 * Éveille un ninja au grade maximum : consomme fragments et ryō,
 * incrémente le rang d'éveil et renforce l'affinité. Pur : retourne un
 * nouvel état ou lève une erreur explicite.
 */
export function awakenNinja(state: PlayerState, ninjaId: string): PlayerState {
  if (!state.ninjas.includes(ninjaId)) {
    throw new Error("Ninja non possédé.");
  }
  if (gradeOf(state, ninjaId) < MAX_GRADE) {
    throw new Error("Éveil réservé aux ninjas au grade maximum.");
  }
  const awakenings = awakeningsOf(state, ninjaId);
  if (!canAwaken(awakenings)) {
    throw new Error("Rang d'éveil maximum atteint.");
  }
  const cost = awakeningCost(awakenings);
  if (state.fragments < cost.fragments) {
    throw new Error(`Fragments insuffisants : ${cost.fragments} requis.`);
  }
  if (state.ryo < cost.ryo) {
    throw new Error(`Ryō insuffisants : ${cost.ryo} requis.`);
  }
  const awakened: PlayerState = {
    ...state,
    fragments: state.fragments - cost.fragments,
    ryo: state.ryo - cost.ryo,
    ninjaAwakenings: { ...state.ninjaAwakenings, [ninjaId]: awakenings + 1 },
  };
  return addAffinityPoints(awakened, ninjaId, AFFINITY_PER_EVOLUTION);
}

/** Crédite des points d'affinité à un ninja possédé (plafonnés positifs). */
export function addAffinityPoints(
  state: PlayerState,
  ninjaId: string,
  points: number
): PlayerState {
  if (!state.ninjas.includes(ninjaId) || points <= 0) return state;
  const current = affinityOf(state, ninjaId);
  return {
    ...state,
    ninjaAffinity: { ...state.ninjaAffinity, [ninjaId]: current + points },
  };
}
