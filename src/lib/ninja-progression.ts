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
  affinityPoints = 0
): EffectiveNinja {
  const g = gradeMultiplier(grade);
  return {
    atk: Math.floor(ninja.atk * g),
    hp: Math.floor(ninja.hp * g),
    chakraMax: Math.floor(ninja.chakraMax * g),
    damageMultiplier: g * affinityBonus(affinityPoints),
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

/**
 * Fait évoluer un ninja possédé : consomme fragments et ryō, incrémente
 * le grade. Pur : retourne un nouvel état ou lève une erreur explicite.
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
  return {
    ...state,
    fragments: state.fragments - cost.fragments,
    ryo: state.ryo - cost.ryo,
    ninjaGrades: { ...state.ninjaGrades, [ninjaId]: grade + 1 },
  };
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
