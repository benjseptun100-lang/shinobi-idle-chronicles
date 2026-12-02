/**
 * Shinobi - Idle Chronicles :: moteur de jeu pur.
 *
 * Ce module ne contient aucune dépendance externe et aucun accès au DOM :
 * toute la logique de progression, d'invocation, de dégâts et de gains
 * hors-ligne est déterministe et testable (injectez `rng` pour les tirages).
 */

import type { EventBonuses } from "./events.ts";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type Rarity = "SSR" | "SR" | "fragment";

export type Element = "feu" | "eau" | "terre" | "foudre" | "vent";

export interface Ninja {
  id: string;
  name: string;
  title: string;
  rarity: Rarity;
  element: Element;
  /** Attaque de base (niveau 1, sans équipement). */
  atk: number;
  /** Points de vie de base. */
  hp: number;
  /** Chakra maximal. */
  chakraMax: number;
  /** Jutsu signature : multiplicateur et coût de chakra. */
  jutsu: { name: string; multiplier: number; chakraCost: number };
}

export interface PlayerState {
  version: number;
  pseudo: string;
  level: number;
  exp: number;
  ryo: number;
  /** Fragments d'invocation : 100 fragments = 1 invocation SR garantie. */
  fragments: number;
  /** Compteur de pitié : invocation SSR garantie au bout de PITY_LIMIT. */
  pity: number;
  /** Collection : ninjas obtenus (indexés par id de ninja). */
  ninjas: string[];
  /** Équipe active : jusqu'à 3 id de ninjas, le premier est le meneur. */
  team: string[];
  /** Grade (étoiles 1 à 5) par ninja possédé. */
  ninjaGrades: Record<string, number>;
  /** Points d'affinité cumulés par ninja possédé. */
  ninjaAffinity: Record<string, number>;
  /** Rang d'éveil (0 à 3) par ninja possédé, au-delà du grade 5. */
  ninjaAwakenings: Record<string, number>;
  /** Niveau (1 à 30) par ninja possédé, nourri par les missions. */
  ninjaLevels: Record<string, number>;
  /** Exp cumulée par ninja possédé. */
  ninjaExp: Record<string, number>;
  /** Talents débloqués (ids) par ninja possédé. */
  ninjaTalents: Record<string, string[]>;
  /** Horodatage du dernier gain hors-ligne enregistré (ms epoch). */
  lastSeenAt: number;
}

// ---------------------------------------------------------------------------
// Constantes d'équilibrage
// ---------------------------------------------------------------------------

export const SAVE_VERSION = 2;

/** Exp nécessaire pour passer du niveau `level` à `level + 1`. */
export function expForLevel(level: number): number {
  return 50 + level * level * 10;
}

export const GACHA = {
  /** Probabilité d'un ninja SSR sur une invocation. */
  SSR_RATE: 0.03,
  /** Probabilité d'un ninja SSR sur la bannière à taux up. */
  BANNER_SSR_RATE: 0.06,
  /** Probabilité d'un ninja SR sur une invocation (sinon fragments). */
  SR_RATE: 0.27,
  /** Coût d'une invocation en ryō. */
  COST: 500,
  /** Invocation SSR garantie à ce nombre de tirages sans SSR. */
  PITY_LIMIT: 60,
  /** Fragments nécessaires pour une invocation SR garantie. */
  FRAGMENTS_PER_PULL: 100,
  /** Fragments obtenus par invocation sans ninja. */
  FRAGMENTS_PER_MISS: 10,
  /** Fragments offerts quand l'invocation tombe sur un ninja déjà possédé. */
  DUPLICATE_FRAGMENTS: { SSR: 50, SR: 25 },
  /** Taille de l'invocation multiple. */
  MULTI_PULL_SIZE: 10,
  /** Remise appliquée à l'invocation multiple (0,9 = -10 %). */
  MULTI_PULL_DISCOUNT: 0.9,
} as const;

/** Coût total d'une invocation multiple (remise incluse). */
export function multiPullCost(size: number = GACHA.MULTI_PULL_SIZE): number {
  return Math.floor(GACHA.COST * size * GACHA.MULTI_PULL_DISCOUNT);
}

/** Gains hors-ligne : plafonds et rythmes de base (par heure). */
export const IDLE = {
  /** Plafond d'accumulation hors-ligne : 8 heures. */
  MAX_HOURS: 8,
  /** Exp de base par heure, au niveau 1. */
  BASE_EXP_PER_HOUR: 60,
  /** Ryō de base par heure. */
  BASE_RYO_PER_HOUR: 40,
} as const;

// ---------------------------------------------------------------------------
// Catalogue de ninjas
// ---------------------------------------------------------------------------

export const NINJAS: Ninja[] = [
  {
    id: "kaen",
    name: "Kaen",
    title: "la Flamme Pourpre",
    rarity: "SSR",
    element: "feu",
    atk: 148,
    hp: 640,
    chakraMax: 120,
    jutsu: { name: "Immolation du Phénix", multiplier: 2.6, chakraCost: 45 },
  },
  {
    id: "raiden",
    name: "Raiden",
    title: "l'Éclair Sans Fin",
    rarity: "SSR",
    element: "foudre",
    atk: 162,
    hp: 560,
    chakraMax: 135,
    jutsu: { name: "Frappe des Mille Volts", multiplier: 2.8, chakraCost: 50 },
  },
  {
    id: "suzume",
    name: "Suzume",
    title: "la Lame Murmurante",
    rarity: "SSR",
    element: "vent",
    atk: 155,
    hp: 600,
    chakraMax: 125,
    jutsu: { name: "Danse des Feuilles Mortes", multiplier: 2.7, chakraCost: 48 },
  },
  {
    id: "mizu",
    name: "Mizu",
    title: "le Reflet du Lac",
    rarity: "SR",
    element: "eau",
    atk: 104,
    hp: 520,
    chakraMax: 100,
    jutsu: { name: "Prison Aqueuse", multiplier: 2.1, chakraCost: 38 },
  },
  {
    id: "iwao",
    name: "Iwao",
    title: "le Mur de Granite",
    rarity: "SR",
    element: "terre",
    atk: 92,
    hp: 690,
    chakraMax: 90,
    jutsu: { name: "Poigne de la Montagne", multiplier: 2.0, chakraCost: 34 },
  },
  {
    id: "hayate",
    name: "Hayate",
    title: "le Vent Rapide",
    rarity: "SR",
    element: "vent",
    atk: 112,
    hp: 470,
    chakraMax: 105,
    jutsu: { name: "Step du Sylphe", multiplier: 2.2, chakraCost: 36 },
  },
  {
    id: "hinoko",
    name: "Hinoko",
    title: "l'Étincelle",
    rarity: "SR",
    element: "foudre",
    atk: 108,
    hp: 500,
    chakraMax: 98,
    jutsu: { name: "Aiguille Foudroyante", multiplier: 2.15, chakraCost: 37 },
  },
  {
    id: "yuki",
    name: "Yuki",
    title: "le Silence Glacé",
    rarity: "SSR",
    element: "eau",
    atk: 151,
    hp: 615,
    chakraMax: 130,
    jutsu: { name: "Zéro Absolu", multiplier: 2.75, chakraCost: 49 },
  },
  {
    id: "tsuchi",
    name: "Tsuchi",
    title: "le Roc Patient",
    rarity: "SR",
    element: "terre",
    atk: 98,
    hp: 655,
    chakraMax: 95,
    jutsu: { name: "Rempart du Colosse", multiplier: 2.05, chakraCost: 35 },
  },
  {
    id: "akuma",
    name: "Akuma",
    title: "l'Empereur des Cendres",
    rarity: "SSR",
    element: "feu",
    atk: 158,
    hp: 625,
    chakraMax: 128,
    jutsu: { name: "Supplice du Bain de Cendres", multiplier: 2.75, chakraCost: 49 },
  },
  {
    id: "ryuji",
    name: "Ryūji",
    title: "le Dragon des Abysses",
    rarity: "SSR",
    element: "eau",
    atk: 146,
    hp: 668,
    chakraMax: 122,
    jutsu: { name: "Maelström du Dragon", multiplier: 2.65, chakraCost: 47 },
  },
  {
    id: "kaguya",
    name: "Kaguya",
    title: "la Voie des Étoiles",
    rarity: "SSR",
    element: "vent",
    atk: 168,
    hp: 548,
    chakraMax: 140,
    jutsu: { name: "Pleurs d'Étoiles Filantes", multiplier: 2.85, chakraCost: 52 },
  },
  {
    id: "kasumi",
    name: "Kasumi",
    title: "la Brume de Rosée",
    rarity: "SR",
    element: "eau",
    atk: 106,
    hp: 512,
    chakraMax: 100,
    jutsu: { name: "Voile de Condensation", multiplier: 2.1, chakraCost: 37 },
  },
  {
    id: "shinra",
    name: "Shinra",
    title: "le Trait de Foudre",
    rarity: "SR",
    element: "foudre",
    atk: 115,
    hp: 482,
    chakraMax: 108,
    jutsu: { name: "Perce-Tonnerre", multiplier: 2.25, chakraCost: 38 },
  },
  {
    id: "kurogane",
    name: "Kurogane",
    title: "le Fer Silencieux",
    rarity: "SR",
    element: "terre",
    atk: 96,
    hp: 702,
    chakraMax: 92,
    jutsu: { name: "Faux de l'Enclume", multiplier: 2.0, chakraCost: 34 },
  },
  {
    id: "amane",
    name: "Amane",
    title: "la Danseuse du Zéphyr",
    rarity: "SR",
    element: "vent",
    atk: 111,
    hp: 498,
    chakraMax: 104,
    jutsu: { name: "Valse des Pétales", multiplier: 2.2, chakraCost: 36 },
  },
];

export function findNinja(id: string): Ninja | undefined {
  return NINJAS.find((n) => n.id === id);
}

// ---------------------------------------------------------------------------
// État initial et migration
// ---------------------------------------------------------------------------

export function createDefaultState(now = Date.now()): PlayerState {
  return {
    version: SAVE_VERSION,
    pseudo: "Shinobi",
    level: 1,
    exp: 0,
    ryo: 300,
    fragments: 0,
    pity: 0,
    ninjas: [],
    team: [],
    ninjaGrades: {},
    ninjaAffinity: {},
    ninjaAwakenings: {},
    ninjaLevels: {},
    ninjaExp: {},
    ninjaTalents: {},
    lastSeenAt: now,
  };
}

/**
 * Normalise une sauvegarde (potentiellement ancienne ou partielle) vers la
 * version courante. Pur : ne lit n'écrit rien, retourne un nouvel état.
 */
export function migrateState(raw: unknown, now = Date.now()): PlayerState {
  const def = createDefaultState(now);
  if (typeof raw !== "object" || raw === null) return def;
  const r = raw as Partial<PlayerState> & { stones?: number };

  const num = (v: unknown, fb: number) =>
    typeof v === "number" && Number.isFinite(v) ? v : fb;

  // Migration v1 -> v2 : la monnaie d'invocation `stones` devient `fragments`.
  const fragments =
    r.version !== undefined && r.version < 2 && r.stones !== undefined
      ? num(r.stones, 0)
      : num(r.fragments, 0);

  const team = Array.isArray(r.team)
    ? r.team.filter((id): id is string => typeof id === "string")
    : [];
  const ninjas = Array.isArray(r.ninjas)
    ? r.ninjas.filter((id): id is string => typeof id === "string")
    : [];

  // Normalisation des grades et affinités : uniquement les ninjas possédés,
  // grades bornés 1..5, points positifs.
  const rawGrades = (r.ninjaGrades ?? {}) as Record<string, unknown>;
  const ninjaGrades: Record<string, number> = {};
  for (const id of ninjas) {
    const g = rawGrades[id];
    ninjaGrades[id] =
      typeof g === "number" && Number.isFinite(g)
        ? Math.max(1, Math.min(5, Math.floor(g)))
        : 1;
  }
  const rawAffinity = (r.ninjaAffinity ?? {}) as Record<string, unknown>;
  const ninjaAffinity: Record<string, number> = {};
  for (const id of ninjas) {
    const a = rawAffinity[id];
    ninjaAffinity[id] =
      typeof a === "number" && Number.isFinite(a) ? Math.max(0, Math.floor(a)) : 0;
  }
  // Éveils : uniquement les ninjas possédés, rangs bornés 0..3.
  const rawAwakenings = (r.ninjaAwakenings ?? {}) as Record<string, unknown>;
  const ninjaAwakenings: Record<string, number> = {};
  for (const id of ninjas) {
    const a = rawAwakenings[id];
    ninjaAwakenings[id] =
      typeof a === "number" && Number.isFinite(a)
        ? Math.max(0, Math.min(3, Math.floor(a)))
        : 0;
  }
  // Niveaux et exp des ninjas : uniquement les ninjas possédés, niveau 1..30.
  const rawLevels = (r.ninjaLevels ?? {}) as Record<string, unknown>;
  const ninjaLevels: Record<string, number> = {};
  const rawNinjaExp = (r.ninjaExp ?? {}) as Record<string, unknown>;
  const ninjaExp: Record<string, number> = {};
  const rawTalents = (r.ninjaTalents ?? {}) as Record<string, unknown>;
  const ninjaTalents: Record<string, string[]> = {};
  for (const id of ninjas) {
    const lv = rawLevels[id];
    ninjaLevels[id] =
      typeof lv === "number" && Number.isFinite(lv)
        ? Math.max(1, Math.min(30, Math.floor(lv)))
        : 1;
    const e = rawNinjaExp[id];
    ninjaExp[id] =
      typeof e === "number" && Number.isFinite(e) ? Math.max(0, Math.floor(e)) : 0;
    const t = rawTalents[id];
    ninjaTalents[id] = Array.isArray(t)
      ? t.filter((x): x is string => typeof x === "string")
      : [];
  }

  return {
    version: SAVE_VERSION,
    pseudo: typeof r.pseudo === "string" && r.pseudo.trim() ? r.pseudo : def.pseudo,
    level: Math.max(1, Math.floor(num(r.level, 1))),
    exp: Math.max(0, num(r.exp, 0)),
    ryo: Math.max(0, num(r.ryo, def.ryo)),
    fragments: Math.max(0, Math.floor(fragments)),
    pity: Math.max(0, Math.floor(num(r.pity, 0))),
    ninjas: [...new Set(ninjas)],
    // L'équipe ne peut référencer que des ninjas possédés.
    team: [...new Set(team)].filter((id) => ninjas.includes(id)).slice(0, 3),
    ninjaGrades,
    ninjaAffinity,
    ninjaAwakenings,
    ninjaLevels,
    ninjaExp,
    ninjaTalents,
    lastSeenAt: num(r.lastSeenAt, now),
  };
}

// ---------------------------------------------------------------------------
// Progression
// ---------------------------------------------------------------------------

export interface LevelUpResult {
  state: PlayerState;
  levelsGained: number;
}

/** Ajoute de l'expérience et applique les montées de niveau en cascade. */
export function gainExp(
  state: PlayerState,
  amount: number,
  expBonusPct = 0
): LevelUpResult {
  if (amount <= 0) return { state, levelsGained: 0 };
  const bonus = Math.max(0, Math.floor(expBonusPct));
  const gained = Math.floor(amount) + Math.floor((Math.floor(amount) * bonus) / 100);
  let s = { ...state, exp: state.exp + gained };
  let levelsGained = 0;
  let need = expForLevel(s.level);
  while (s.exp >= need) {
    s = { ...s, exp: s.exp - need, level: s.level + 1 };
    levelsGained += 1;
    need = expForLevel(s.level);
  }
  return { state: s, levelsGained };
}

export function addRyo(state: PlayerState, amount: number): PlayerState {
  return { ...state, ryo: Math.max(0, Math.floor(state.ryo + amount)) };
}

// ---------------------------------------------------------------------------
// Invocations (gacha)
// ---------------------------------------------------------------------------

export type PullOutcome =
  | { kind: "ninja"; ninja: Ninja; isNew: boolean }
  | { kind: "fragment"; amount: number };

export interface GachaResult {
  state: PlayerState;
  outcome: PullOutcome;
}

/** Ninja SSR mis en avant par la bannière : rotation hebdomadaire déterministe. */
export function featuredSSR(now = Date.now()): Ninja {
  const pool = NINJAS.filter((n) => n.rarity === "SSR");
  const week = Math.floor(now / (7 * 24 * 3_600_000));
  return pool[Math.abs(week) % pool.length];
}

/**
 * Finalise un tirage gagnant : ajoute le ninja (ou convertit le doublon
 * en fragments d'invocation via `GACHA.DUPLICATE_FRAGMENTS`).
 */
function finalizePull(s: PlayerState, ninja: Ninja, wasOwned: boolean): GachaResult {
  let next = addPulledNinja(s, ninja);
  if (wasOwned) {
    const dup = GACHA.DUPLICATE_FRAGMENTS[ninja.rarity as "SSR" | "SR"] ?? 0;
    if (dup > 0) next = addFragments(next, dup);
  }
  return { state: next, outcome: { kind: "ninja", ninja, isNew: !wasOwned } };
}

/**
 * Effectue une invocation. Déterministe si `rng` est fourni.
 * Garantit un SSR au bout de `GACHA.PITY_LIMIT` tirages sans SSR.
 * En mode bannière (`banner = true`) : taux de SSR doublé et la pitié
 * garantit le SSR en vedette de la semaine (`featuredSSR`).
 */
export function pullGacha(
  state: PlayerState,
  rng: () => number = Math.random,
  banner = false,
  ssrBonus = 0
): GachaResult {
  if (state.ryo < GACHA.COST) {
    throw new Error("Ryō insuffisant pour une invocation.");
  }

  let s = addRyo(state, -GACHA.COST);
  const roll = rng();
  const forcedSsr = s.pity + 1 >= GACHA.PITY_LIMIT;
  const ssrRate = Math.min(0.9, (banner ? GACHA.BANNER_SSR_RATE : GACHA.SSR_RATE) + ssrBonus);

  if (forcedSsr || roll < ssrRate) {
    const pool = NINJAS.filter((n) => n.rarity === "SSR");
    let ninja: Ninja;
    if (banner) {
      // Bannière : pitié = SSR en vedette ; sinon 50 % de chances de l'obtenir.
      ninja =
        forcedSsr || rng() < 0.5 ? featuredSSR() : pool[Math.floor(rng() * pool.length)];
    } else {
      ninja = pool[Math.floor(rng() * pool.length)];
    }
    s = { ...s, pity: 0 };
    return finalizePull(s, ninja, state.ninjas.includes(ninja.id));
  }

  if (roll < ssrRate + GACHA.SR_RATE) {
    const pool = NINJAS.filter((n) => n.rarity === "SR");
    const ninja = pool[Math.floor(rng() * pool.length)];
    s = { ...s, pity: s.pity + 1 };
    return finalizePull(s, ninja, state.ninjas.includes(ninja.id));
  }

  // Échec : fragments, avec consolation d'un SR garanti à 100 fragments.
  let fragments = s.fragments + GACHA.FRAGMENTS_PER_MISS;
  if (fragments >= GACHA.FRAGMENTS_PER_PULL) {
    fragments -= GACHA.FRAGMENTS_PER_PULL;
    const pool = NINJAS.filter((n) => n.rarity === "SR");
    const ninja = pool[Math.floor(rng() * pool.length)];
    s = { ...s, pity: s.pity + 1, fragments };
    return finalizePull(s, ninja, state.ninjas.includes(ninja.id));
  }

  s = { ...s, pity: s.pity + 1, fragments };
  return { state: s, outcome: { kind: "fragment", amount: GACHA.FRAGMENTS_PER_MISS } };
}

function addPulledNinja(state: PlayerState, ninja: Ninja): PlayerState {
  const isNew = !state.ninjas.includes(ninja.id);
  const ninjas = isNew ? [...state.ninjas, ninja.id] : state.ninjas;
  // Les nouveaux ninjas rejoignent l'équipe si elle n'est pas pleine.
  const team =
    isNew && state.team.length < 3 ? [...state.team, ninja.id] : state.team;
  // Un nouveau ninja démarre au grade 1, éveil 0, niveau 1, zéro exp/affinité.
  const ninjaGrades = isNew
    ? { ...state.ninjaGrades, [ninja.id]: 1 }
    : state.ninjaGrades;
  const ninjaAffinity = isNew
    ? { ...state.ninjaAffinity, [ninja.id]: 0 }
    : state.ninjaAffinity;
  const ninjaAwakenings = isNew
    ? { ...state.ninjaAwakenings, [ninja.id]: 0 }
    : state.ninjaAwakenings;
  const ninjaLevels = isNew
    ? { ...state.ninjaLevels, [ninja.id]: 1 }
    : state.ninjaLevels;
  const ninjaExp = isNew ? { ...state.ninjaExp, [ninja.id]: 0 } : state.ninjaExp;
  const ninjaTalents = isNew
    ? { ...state.ninjaTalents, [ninja.id]: [] }
    : state.ninjaTalents;
  return {
    ...state,
    ninjas,
    team,
    ninjaGrades,
    ninjaAffinity,
    ninjaAwakenings,
    ninjaLevels,
    ninjaExp,
    ninjaTalents,
  };
}

/**
 * Redéfinit le groupe actif : trois emplacements maximum, uniquement des
 * ninjas possédés, sans doublon. Le premier est le meneur.
 */
export function setTeam(state: PlayerState, ids: string[]): PlayerState {
  const team = [...new Set(ids)]
    .filter((id) => state.ninjas.includes(id))
    .slice(0, 3);
  return { ...state, team };
}

export interface GachaMultiResult {
  state: PlayerState;
  outcomes: PullOutcome[];
}

/**
 * Invocation multiple : `size` tirages enchaînés avec remise, et garantie
 * d'obtenir au moins un ninja SR ou mieux. Si les tirages n'ont produit
 * aucun ninja, un SR bonus (hors coût, sans toucher à la pitié) est ajouté.
 */
export function pullMultiGacha(
  state: PlayerState,
  size: number = GACHA.MULTI_PULL_SIZE,
  rng: () => number = Math.random,
  banner = false,
  ssrBonus = 0
): GachaMultiResult {
  if (state.ryo < multiPullCost(size)) {
    throw new Error("Ryō insuffisants pour une invocation multiple.");
  }
  let s = addRyo(state, -multiPullCost(size));
  const outcomes: PullOutcome[] = [];
  for (let i = 0; i < size; i++) {
    // Le coût global est déjà payé : on neutralise le débit de `pullGacha`
    // en créditant temporairement un tirage, le solde réel est préservé.
    const r = pullGacha({ ...s, ryo: s.ryo + GACHA.COST }, rng, banner, ssrBonus);
    s = r.state;
    outcomes.push(r.outcome);
  }
  if (!outcomes.some((o) => o.kind === "ninja")) {
    const pool = NINJAS.filter((n) => n.rarity === "SR");
    const ninja = pool[Math.floor(rng() * pool.length)];
    const r = finalizePull(s, ninja, s.ninjas.includes(ninja.id));
    s = r.state;
    outcomes.push(r.outcome);
  }
  return { state: s, outcomes };
}

/** Ajoute des fragments d'invocation (gains de missions, coffres). */
export function addFragments(state: PlayerState, amount: number): PlayerState {
  return { ...state, fragments: Math.max(0, Math.floor(state.fragments + amount)) };
}

// ---------------------------------------------------------------------------
// Combat : dégâts et chakra
// ---------------------------------------------------------------------------

export interface Combatant {
  atk: number;
  hp: number;
  chakra: number;
  chakraMax: number;
}

/**
 * Calcule les dégâts d'une attaque. Un jutsu n'est utilisable que si le
 * chakra disponible couvre son coût ; sinon l'attaque est simple.
 * Renvoie les dégâts et le chakra consommé.
 */
export function computeDamage(
  attacker: Combatant,
  jutsu: { multiplier: number; chakraCost: number } | null,
  rng: () => number = Math.random
): { damage: number; chakraUsed: number; jutsuUsed: boolean } {
  if (jutsu && attacker.chakra >= jutsu.chakraCost) {
    // Variance de ±10 % autour du multiplicateur.
    const variance = 0.9 + rng() * 0.2;
    return {
      damage: Math.floor(attacker.atk * jutsu.multiplier * variance),
      chakraUsed: jutsu.chakraCost,
      jutsuUsed: true,
    };
  }
  const variance = 0.9 + rng() * 0.2;
  return { damage: Math.floor(attacker.atk * variance), chakraUsed: 0, jutsuUsed: false };
}

/** Chakra régénéré après `elapsedMs` (taux de base : 5 % du max par minute). */
export function computeChakraRegen(chakraMax: number, elapsedMs: number): number {
  const minutes = Math.max(0, elapsedMs) / 60_000;
  return Math.floor(chakraMax * 0.05 * minutes);
}

// ---------------------------------------------------------------------------
// Gains hors-ligne (idle)
// ---------------------------------------------------------------------------

export interface IdleRates {
  /** Exp par heure, après bonus de bâtiments. */
  expPerHour: number;
  /** Ryō par heure, après bonus de bâtiments. */
  ryoPerHour: number;
}

export interface IdleGains {
  exp: number;
  ryo: number;
  /** Durée réellement créditée, en ms (plafonnée). */
  creditedMs: number;
}

/**
 * Calcule les gains accumulés hors-ligne depuis `lastSeenAt`.
 * Les rythmes dépendent du niveau et des bonus de bâtiments (fournis
 * par la couche RPG, ce module reste indépendant).
 */
export function computeIdleGains(
  state: PlayerState,
  rates: IdleRates,
  now = Date.now(),
  bonus: EventBonuses = {}
): IdleGains {
  const elapsed = Math.max(0, now - state.lastSeenAt);
  const cappedMs = Math.min(elapsed, IDLE.MAX_HOURS * 3_600_000);
  const hours = cappedMs / 3_600_000;
  return {
    exp: Math.floor(rates.expPerHour * hours * (1 + (bonus.expPct ?? 0) / 100)),
    ryo: Math.floor(rates.ryoPerHour * hours * (1 + (bonus.ryoPct ?? 0) / 100)),
    creditedMs: cappedMs,
  };
}

/** Rythmes de base, croissant avec le niveau (bonus de bâtiments à part). */
export function baseIdleRates(state: PlayerState): IdleRates {
  return {
    expPerHour: IDLE.BASE_EXP_PER_HOUR * (1 + state.level * 0.08),
    ryoPerHour: IDLE.BASE_RYO_PER_HOUR * (1 + state.level * 0.06),
  };
}
