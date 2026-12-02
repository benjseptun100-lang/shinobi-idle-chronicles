/**
 * Shinobi - Idle Chronicles :: couche RPG pure.
 *
 * Rangs de shinobi, statistiques dérivées, structures du village
 * (objectifs de bâtiments) et quêtes PNJ déverrouillées par niveau.
 * Aucune dépendance externe : les effets de bâtiments sont retournés
 * sous forme de multiplicateurs consommés par le moteur (`game.ts`).
 */

import { expForLevel, findNinja, type PlayerState } from "./game.ts";
import type { Chronicle, ChronicleKind } from "./chronicle.ts";
import {
  awakeningsOf,
  effectiveNinja,
  ninjaLevelOf,
  talentBonusOf,
} from "./ninja-progression.ts";

// ---------------------------------------------------------------------------
// Rangs de shinobi
// ---------------------------------------------------------------------------

export interface Rank {
  id: string;
  name: string;
  /** Niveau du joueur requis. */
  minLevel: number;
  /** Bonus global de dégâts, en pourcentage cumulatif. */
  atkBonus: number;
  color: string;
}

export const RANKS: Rank[] = [
  { id: "aspirant", name: "Aspirant", minLevel: 1, atkBonus: 0, color: "#9ca3af" },
  { id: "genin", name: "Genin", minLevel: 5, atkBonus: 5, color: "#60a5fa" },
  { id: "chunin", name: "Chūnin", minLevel: 12, atkBonus: 12, color: "#34d399" },
  { id: "jonin", name: "Jōnin", minLevel: 20, atkBonus: 22, color: "#a78bfa" },
  { id: "anbu", name: "Anbu", minLevel: 28, atkBonus: 35, color: "#f472b6" },
  { id: "kage", name: "Kage", minLevel: 40, atkBonus: 55, color: "#fbbf24" },
];

// ---------------------------------------------------------------------------
// Titres de personnalisation, déverrouillés par rang
// ---------------------------------------------------------------------------

export interface PlayerTitle {
  id: string;
  label: string;
  /** Niveau du joueur requis. */
  minLevel: number;
  /** Exploit requis en plus du niveau (succès, codex, guilde, chronique). */
  requires?: {
    achievementId?: string;
    codexId?: string;
    inGuild?: boolean;
    /** Exploit de chronique : entrées visées et seuil. */
    chronicle?: { kinds?: ChronicleKind[]; count: number; everyKind?: boolean };
  };
  /** Condition affichée quand le titre est verrouillé. */
  hint?: string;
}

export const TITLES: PlayerTitle[] = [
  { id: "aspirant", label: "Aspirant du Village", minLevel: 1 },
  { id: "louvre-nuit", label: "Louve de Nuit", minLevel: 5 },
  { id: "lame-brume", label: "Lame dans la Brume", minLevel: 12 },
  { id: "oeil-orage", label: "Œil de l'Orage", minLevel: 20 },
  { id: "ombre-anbu", label: "Ombre de l'Anbu", minLevel: 28 },
  { id: "foudre-kage", label: "Foudre du Kage", minLevel: 40 },
  { id: "champion-guilde", label: "Champion de Guilde", minLevel: 1, requires: { inGuild: true } },
  { id: "collectionneur", label: "Collectionneur Émérite", minLevel: 1, requires: { codexId: "c-8" } },
  { id: "lame-eternelle", label: "Lame Éternelle", minLevel: 1, requires: { achievementId: "star-5" } },
  { id: "legende-village", label: "Légende du Village", minLevel: 1, requires: { codexId: "c-16" } },
  // Titres narratifs : débloqués par le journal de bord de campagne.
  {
    id: "premiere-encre",
    label: "Première Encre",
    minLevel: 1,
    requires: { chronicle: { count: 1 } },
    hint: "1 entrée de chronique",
  },
  {
    id: "lame-du-village",
    label: "Lame du Village",
    minLevel: 1,
    requires: { chronicle: { kinds: ["victoire"], count: 5 } },
    hint: "5 victoires chroniquées",
  },
  {
    id: "eveil-du-sage",
    label: "Éveil du Sage",
    minLevel: 1,
    requires: { chronicle: { kinds: ["eveil"], count: 1 } },
    hint: "1 éveil du Kage chroniqué",
  },
  {
    id: "enfant-de-la-lune",
    label: "Enfant de la Lune",
    minLevel: 1,
    requires: { chronicle: { kinds: ["convergence"], count: 1 } },
    hint: "1 Convergence vécue",
  },
  {
    id: "chroniqueur",
    label: "Chroniqueur du Village",
    minLevel: 1,
    requires: { chronicle: { count: 15 } },
    hint: "15 entrées de chronique",
  },
  {
    id: "legende-vivante",
    label: "Légende Vivante",
    minLevel: 1,
    requires: { chronicle: { count: 1, everyKind: true } },
    hint: "les 4 types d'exploits chroniqués",
  },
];

export function findTitle(id: string): PlayerTitle | undefined {
  return TITLES.find((t) => t.id === id);
}

/** Titres accessibles au niveau donné (sans tenir compte des exploits). */
export function unlockedTitles(level: number): PlayerTitle[] {
  return TITLES.filter((t) => level >= t.minLevel);
}

export interface TitleContext {
  /** Succès débloqués. */
  achievements: string[];
  /** Paliers de codex réclamés. */
  codexClaimed: string[];
  /** Vrai si le joueur a rejoint une guilde. */
  inGuild: boolean;
  /** Journal de bord de campagne (titres narratifs). */
  chronicle: Chronicle;
}

/** Vrai si le titre est débloqué (niveau + exploit éventuel). */
export function titleUnlocked(t: PlayerTitle, level: number, ctx: TitleContext): boolean {
  if (level < t.minLevel) return false;
  const r = t.requires;
  if (!r) return true;
  if (r.achievementId && !ctx.achievements.includes(r.achievementId)) return false;
  if (r.codexId && !ctx.codexClaimed.includes(r.codexId)) return false;
  if (r.inGuild && !ctx.inGuild) return false;
  if (r.chronicle) {
    const c = ctx.chronicle;
    if (r.chronicle.everyKind) {
      const kinds: ChronicleKind[] = ["victoire", "eveil", "evenement", "convergence"];
      if (!kinds.every((k) => c.some((e) => e.kind === k))) return false;
    }
    const relevant = r.chronicle.kinds ? c.filter((e) => r.chronicle.kinds?.includes(e.kind)) : c;
    if (relevant.length < r.chronicle.count) return false;
  }
  return true;
}

/** Titres effectivement disponibles pour un joueur (niveau + exploits). */
export function availableTitles(level: number, ctx: TitleContext): PlayerTitle[] {
  return TITLES.filter((t) => titleUnlocked(t, level, ctx));
}

export function rankForLevel(level: number): Rank {
  let current = RANKS[0];
  for (const r of RANKS) if (level >= r.minLevel) current = r;
  return current;
}

export function nextRank(level: number): Rank | null {
  return RANKS.find((r) => r.minLevel > level) ?? null;
}

// ---------------------------------------------------------------------------
// Statistiques dérivées et équipement
// ---------------------------------------------------------------------------

export type StatKey = "force" | "agilite" | "chakra" | "endurance";

export interface Stats {
  force: number;
  agilite: number;
  chakra: number;
  endurance: number;
}

export type Slot = "arme" | "artefact" | "tenue" | "talisman";

export const SLOTS: Slot[] = ["arme", "artefact", "tenue", "talisman"];

export const SLOT_INFO: Record<Slot, { label: string; glyph: string }> = {
  arme: { label: "Arme", glyph: "刀" },
  artefact: { label: "Artefact", glyph: "珠" },
  tenue: { label: "Tenue", glyph: "衣" },
  talisman: { label: "Talisman", glyph: "札" },
};

export interface Equipment {
  id: string;
  name: string;
  slot: Slot;
  rarity: "commun" | "rare" | "epique";
  bonuses: Partial<Stats>;
  /** Prix en ryō à l'échoppe (route 4). */
  price: number;
  /** Ensemble thématique : 2 pièces équipées activent le bonus de set. */
  set?: string;
}

/** Niveau maximal d'amélioration d'un article (niveaux payants en ryō). */
export const MAX_ITEM_LEVEL = 5;

/** Bonus de set : activé quand toutes les pièces du set sont équipées. */
export const SET_BONUSES: Record<string, { label: string; bonuses: Partial<Stats> }> = {
  givre: { label: "Ensemble Givre", bonuses: { agilite: 12 } },
  roc: { label: "Ensemble Roc", bonuses: { endurance: 20 } },
  legende: { label: "Ensemble Légende", bonuses: { force: 15, chakra: 15 } },
  onde: { label: "Ensemble Onde", bonuses: { chakra: 10, agilite: 8 } },
};

export interface SetProgress {
  setId: string;
  label: string;
  /** Pièces du set actuellement équipées. */
  pieces: number;
  /** Pièces du set présentes dans le catalogue. */
  total: number;
  active: boolean;
  bonuses: Partial<Stats>;
}

/** Progression des ensembles d'équipement actuellement équipés. */
export function setProgress(equipped: Equipped): SetProgress[] {
  const equippedItems = SLOTS.map((s) => equipped[s]).filter(
    (id): id is string => id !== null
  );
  const result: SetProgress[] = [];
  for (const [setId, def] of Object.entries(SET_BONUSES)) {
    const pieces = equippedItems.filter(
      (id) => EQUIPMENT.find((e) => e.id === id)?.set === setId
    ).length;
    const total = EQUIPMENT.filter((e) => e.set === setId).length;
    if (total === 0) continue;
    result.push({
      setId,
      label: def.label,
      pieces,
      total,
      active: pieces >= total,
      bonuses: def.bonuses,
    });
  }
  return result.filter((s) => s.pieces > 0);
}

export const EQUIPMENT: Equipment[] = [
  { id: "kunai", name: "Kunai trempé", slot: "arme", rarity: "commun", bonuses: { force: 6 }, price: 120 },
  { id: "shuriken-fete", name: "Shuriken de fête", slot: "arme", rarity: "commun", bonuses: { agilite: 8 }, price: 150 },
  { id: "katana-brume", name: "Katana de Brume", slot: "arme", rarity: "rare", bonuses: { force: 18, agilite: 6 }, price: 620, set: "givre" },
  { id: "collier-onde", name: "Collier d'Onde", slot: "artefact", rarity: "rare", bonuses: { chakra: 25, endurance: 12 }, price: 580, set: "onde" },
  { id: "miroir-anciens", name: "Miroir des Anciens", slot: "artefact", rarity: "epique", bonuses: { force: 20, chakra: 40 }, price: 0, set: "legende" }, // VIP uniquement
  { id: "sceau-pierre", name: "Sceau de Pierre", slot: "artefact", rarity: "epique", bonuses: { endurance: 30, force: 12 }, price: 1400, set: "roc" },
  { id: "foulard-givre", name: "Foulard de Givre", slot: "artefact", rarity: "epique", bonuses: { agilite: 20, chakra: 22 }, price: 1800, set: "givre" },
  { id: "kimono-aube", name: "Kimono de l'Aube", slot: "tenue", rarity: "commun", bonuses: { endurance: 10, chakra: 6 }, price: 300 },
  { id: "armure-plaques", name: "Armure de Plaques", slot: "tenue", rarity: "rare", bonuses: { endurance: 24, force: 6 }, price: 950, set: "roc" },
  { id: "manteau-nuit", name: "Manteau de Nuit", slot: "tenue", rarity: "epique", bonuses: { agilite: 18, endurance: 14, chakra: 10 }, price: 2100 },
  { id: "omamori-renard", name: "Omamori du Renard", slot: "talisman", rarity: "commun", bonuses: { agilite: 10, chakra: 8 }, price: 350, set: "onde" },
  { id: "sceau-tonnerre", name: "Sceau du Tonnerre", slot: "talisman", rarity: "rare", bonuses: { force: 16, chakra: 12 }, price: 1100 },
  { id: "talisman-kage", name: "Talisman du Kage", slot: "talisman", rarity: "epique", bonuses: { force: 18, agilite: 12, endurance: 12, chakra: 20 }, price: 2600, set: "legende" },
];

export interface Equipped {
  arme: string | null;
  artefact: string | null;
  tenue: string | null;
  talisman: string | null;
}

export function emptyEquipped(): Equipped {
  return { arme: null, artefact: null, tenue: null, talisman: null };
}

/**
 * Statistiques du joueur : base issue du niveau, bonus de rang,
 * bonus de l'équipe de ninjas et bonus d'équipement.
 */
export function computeStats(
  state: PlayerState,
  equipped: Equipped,
  itemLevels: Record<string, number> = {},
  prestigeSeals = 0,
  craftStatPct = 0
): Stats {
  const rank = rankForLevel(state.level);
  const scale = (1 + state.level * 0.05) * (1 + rank.atkBonus / 100);

  let force = Math.floor(10 * scale);
  let agilite = Math.floor(8 * scale);
  let chakra = Math.floor(12 * scale);
  let endurance = Math.floor(9 * scale);

  for (const id of state.team) {
    const n = findNinja(id);
    if (!n) continue;
    // Statistiques effectives : grade (étoiles), éveil, niveau et affinité.
    const eff = effectiveNinja(
      n,
      state.ninjaGrades[id] ?? 1,
      state.ninjaAffinity[id] ?? 0,
      awakeningsOf(state, id),
      ninjaLevelOf(state, id),
      talentBonusOf(state, id)
    );
    force += Math.floor((eff.atk * eff.damageMultiplier) / 12);
    chakra += Math.floor(eff.chakraMax / 20);
    endurance += Math.floor(eff.hp / 60);
    agilite += n.element === "vent" || n.element === "foudre" ? 4 : 2;
  }

  for (const slot of SLOTS) {
    const itemId = equipped[slot];
    if (!itemId) continue;
    const item = EQUIPMENT.find((e) => e.id === itemId);
    if (!item) continue;
    // Niveau d'amélioration : +10 % des bonus de l'article par niveau.
    const lv = Math.max(0, Math.min(MAX_ITEM_LEVEL, itemLevels[itemId] ?? 0));
    const mult = 1 + 0.1 * lv;
    force += Math.floor((item.bonuses.force ?? 0) * mult);
    agilite += Math.floor((item.bonuses.agilite ?? 0) * mult);
    chakra += Math.floor((item.bonuses.chakra ?? 0) * mult);
    endurance += Math.floor((item.bonuses.endurance ?? 0) * mult);
  }

  // Bonus de set : toutes les pièces d'un ensemble équipées.
  for (const sp of setProgress(equipped)) {
    if (!sp.active) continue;
    force += sp.bonuses.force ?? 0;
    agilite += sp.bonuses.agilite ?? 0;
    chakra += sp.bonuses.chakra ?? 0;
    endurance += sp.bonuses.endurance ?? 0;
  }

  // Éveil du Kage : +2 % de statistiques par sceau accumulé ;
  // artisanat : Sceaux de Vigueur, +1 % de statistiques par sceau gravé.
  const sealMult =
    1 + Math.max(0, Math.floor(prestigeSeals)) * 0.02 + Math.max(0, craftStatPct) / 100;
  return {
    force: Math.floor(force * sealMult),
    agilite: Math.floor(agilite * sealMult),
    chakra: Math.floor(chakra * sealMult),
    endurance: Math.floor(endurance * sealMult),
  };
}

// ---------------------------------------------------------------------------
// Village : bâtiments et objectifs
// ---------------------------------------------------------------------------

export type BuildingId =
  | "dojo"
  | "tour-missions"
  | "bibliotheque"
  | "forge"
  | "echoppe"
  | "sanctuaire";

export interface BuildingLevel {
  /** Coût de la montée au présent niveau, en ryō. */
  cost: number;
  /** Objectif d'expérience cumulative à investir (missions, entraînements). */
  expObjective: number;
}

export interface Building {
  id: BuildingId;
  name: string;
  description: string;
  icon: string;
  /** Niveau du joueur requis pour débloquer le bâtiment. */
  unlockLevel: number;
  /** Position sur la carte du village (SVG 0-100). */
  position: { x: number; y: number };
  levels: BuildingLevel[];
  /** PNJ associé, donneur de quêtes. */
  npc: { name: string; role: string };
}

export const BUILDINGS: Building[] = [
  {
    id: "dojo",
    name: "Dōjō",
    description: "Entraînement au corps à corps. Améliore les gains d'exp hors-ligne.",
    icon: "dojo",
    unlockLevel: 1,
    position: { x: 24, y: 30 },
    npc: { name: "Maître Gorō", role: "Instructeur du dōjō" },
    levels: [
      { cost: 0, expObjective: 0 },
      { cost: 250, expObjective: 200 },
      { cost: 700, expObjective: 600 },
      { cost: 1800, expObjective: 1600 },
      { cost: 4200, expObjective: 4000 },
      { cost: 9000, expObjective: 9000 },
    ],
  },
  {
    id: "tour-missions",
    name: "Tour des Missions",
    description: "Tableau des missions du village. Augmente les récompenses de quêtes.",
    icon: "tower",
    unlockLevel: 3,
    position: { x: 62, y: 22 },
    npc: { name: "Chūnin Rin", role: "Répartitrice de missions" },
    levels: [
      { cost: 0, expObjective: 0 },
      { cost: 300, expObjective: 250 },
      { cost: 850, expObjective: 750 },
      { cost: 2100, expObjective: 2000 },
      { cost: 5000, expObjective: 4800 },
    ],
  },
  {
    id: "bibliotheque",
    name: "Bibliothèque des Parchemins",
    description: "Sagesse des Anciens. Accélère la régénération de chakra.",
    icon: "scroll",
    unlockLevel: 6,
    position: { x: 80, y: 55 },
    npc: { name: "Scribe Jūrō", role: "Gardien des parchemins" },
    levels: [
      { cost: 0, expObjective: 0 },
      { cost: 400, expObjective: 300 },
      { cost: 1100, expObjective: 900 },
      { cost: 2600, expObjective: 2400 },
    ],
  },
  {
    id: "forge",
    name: "Forge",
    description: "Réparation et amélioration des armes. Renforce l'équipement.",
    icon: "forge",
    unlockLevel: 10,
    position: { x: 40, y: 68 },
    npc: { name: "Forgeronne Ayame", role: "Maîtresse de forge" },
    levels: [
      { cost: 0, expObjective: 0 },
      { cost: 600, expObjective: 500 },
      { cost: 1500, expObjective: 1300 },
      { cost: 3400, expObjective: 3200 },
    ],
  },
  {
    id: "echoppe",
    name: "Échoppe",
    description: "Marché du village. Achat et vente d'armes et d'artefacts.",
    icon: "shop",
    unlockLevel: 8,
    position: { x: 14, y: 72 },
    npc: { name: "Marchand Denbeï", role: "Commerçant ambulant" },
    levels: [
      { cost: 0, expObjective: 0 },
      { cost: 500, expObjective: 400 },
      { cost: 1300, expObjective: 1100 },
      { cost: 3000, expObjective: 2800 },
    ],
  },
  {
    id: "sanctuaire",
    name: "Sanctuaire",
    description: "Bénédiction des anciens : augmente les fragments obtenus en mission.",
    icon: "shrine",
    unlockLevel: 14,
    position: { x: 55, y: 82 },
    npc: { name: "Prêtresse Hana", role: "Gardienne du sanctuaire" },
    levels: [
      { cost: 0, expObjective: 0 },
      { cost: 1200, expObjective: 1000 },
      { cost: 3000, expObjective: 2600 },
      { cost: 6500, expObjective: 6000 },
      { cost: 12000, expObjective: 11000 },
    ],
  },
];

export function findBuilding(id: BuildingId): Building {
  const b = BUILDINGS.find((x) => x.id === id);
  if (!b) throw new Error(`Bâtiment inconnu : ${id}`);
  return b;
}

export interface BuildingObjective {
  /** Niveau visé (currentLevel + 1), ou null si niveau maximum atteint. */
  targetLevel: number | null;
  cost: number | null;
  expObjective: number | null;
  /** Exp déjà investie dans ce bâtiment. */
  expInvested: number;
}

/**
 * Objectif de progression du bâtiment : prochain niveau, son coût en ryō
 * et l'expérience cumulative à investir (gagnée via quêtes et entraînements).
 */
export function buildingObjective(
  building: Building,
  currentLevel: number,
  expInvested: number
): BuildingObjective {
  const target = currentLevel + 1;
  if (target >= building.levels.length) {
    return { targetLevel: null, cost: null, expObjective: null, expInvested };
  }
  const next = building.levels[target];
  return { targetLevel: target, cost: next.cost, expObjective: next.expObjective, expInvested };
}

export interface BuildingEffects {
  /** Multiplicateur des gains d'exp hors-ligne (1 = aucun bonus). */
  idleExpMultiplier: number;
  /** Multiplicateur des gains de ryō hors-ligne. */
  idleRyoMultiplier: number;
  /** Multiplicateur des récompenses de quêtes. */
  questRewardMultiplier: number;
  /** Multiplicateur de régénération de chakra. */
  chakraRegenMultiplier: number;
  /** Bonus de statistiques d'équipement (pourcentage). */
  equipmentBonus: number;
  /** Multiplicateur des fragments obtenus en mission (Sanctuaire). */
  missionFragmentsMultiplier: number;
}

/**
 * Agrège les effets des niveaux de bâtiments possédés.
 * Chaque niveau apporte +10 % sur l'effet du bâtiment concerné.
 */
export function computeBuildingEffects(
  levels: Partial<Record<BuildingId, number>>
): BuildingEffects {
  const lvl = (id: BuildingId) => Math.max(0, levels[id] ?? 0);
  const bonus = (id: BuildingId) => 1 + 0.1 * lvl(id);
  return {
    idleExpMultiplier: bonus("dojo"),
    idleRyoMultiplier: 1 + 0.08 * lvl("echoppe"),
    questRewardMultiplier: bonus("tour-missions"),
    chakraRegenMultiplier: 1 + 0.15 * lvl("bibliotheque"),
    equipmentBonus: 0.1 * lvl("forge"),
    missionFragmentsMultiplier: 1 + 0.15 * lvl("sanctuaire"),
  };
}

// ---------------------------------------------------------------------------
// Quêtes PNJ
// ---------------------------------------------------------------------------

export interface QuestRewards {
  exp: number;
  ryo: number;
  /** Id d'équipement optionnel. */
  itemId?: string;
  /** Fragments d'invocation optionnels. */
  fragments?: number;
}

export interface NpcQuest {
  id: string;
  title: string;
  description: string;
  npcName: string;
  /** Bâtiment d'où la quête est donnée. */
  buildingId: BuildingId;
  /** Niveau du joueur requis pour débloquer la quête. */
  unlockLevel: number;
  /** Quête à terminer avant celle-ci. */
  requires?: string;
  /** Objectif chiffré, textuel pour l'affichage. */
  objective: { kind: "exp_cumule" | "victoires" | "invocations" | "mini_jeux"; amount: number; label: string };
  rewards: QuestRewards;
}

export const NPC_QUESTS: NpcQuest[] = [
  {
    id: "q1-premiers-pas",
    title: "Les premiers pas",
    description: "Le Maître Gorō vous observe : accumulez de l'expérience au dōjō.",
    npcName: "Maître Gorō",
    buildingId: "dojo",
    unlockLevel: 1,
    objective: { kind: "exp_cumule", amount: 150, label: "Gagner 150 exp" },
    rewards: { exp: 80, ryo: 100 },
  },
  {
    id: "q2-vol-shuriken",
    title: "Le vol du shuriken",
    description: "Un shuriken a disparu de la forge. Retrouvez sa trace.",
    npcName: "Forgeronne Ayame",
    buildingId: "dojo",
    unlockLevel: 2,
    requires: "q1-premiers-pas",
    objective: { kind: "victoires", amount: 3, label: "Remporter 3 entraînements" },
    rewards: { exp: 150, ryo: 180, itemId: "kunai" },
  },
  {
    id: "q3-tableau",
    title: "Le tableau de Rin",
    description: "Rin veut éprouver votre fiabilité avant de vous confier des missions.",
    npcName: "Chūnin Rin",
    buildingId: "tour-missions",
    unlockLevel: 3,
    objective: { kind: "exp_cumule", amount: 600, label: "Gagner 600 exp" },
    rewards: { exp: 220, ryo: 260 },
  },
  {
    id: "q4-entrainement-sceau",
    title: "L'entraînement au sceau",
    description: "Jūrō enseigne les sceaux : réussissez des mini-jeux du parchemin.",
    npcName: "Scribe Jūrō",
    buildingId: "bibliotheque",
    unlockLevel: 6,
    objective: { kind: "mini_jeux", amount: 5, label: "Réussir 5 mini-jeux" },
    rewards: { exp: 400, ryo: 350, itemId: "shuriken-fete" },
  },
  {
    id: "q5-livraison",
    title: "La livraison de l'échoppe",
    description: "Denbeï a besoin d'un porteur discret pour ses colis.",
    npcName: "Marchand Denbeï",
    buildingId: "echoppe",
    unlockLevel: 8,
    requires: "q3-tableau",
    objective: { kind: "victoires", amount: 10, label: "Remporter 10 entraînements" },
    rewards: { exp: 650, ryo: 700, itemId: "collier-onde" },
  },
  {
    id: "q6-lame-brume",
    title: "La lame de brume",
    description: "Ayame forge une arme légendaire : montrez votre valeur.",
    npcName: "Forgeronne Ayame",
    buildingId: "forge",
    unlockLevel: 10,
    requires: "q2-vol-shuriken",
    objective: { kind: "invocations", amount: 5, label: "Réaliser 5 invocations" },
    rewards: { exp: 900, ryo: 500, itemId: "katana-brume" },
  },
  {
    id: "q7-eglomire",
    title: "Le pacte des Anciens",
    description: "Les parchemins scellés ne s'ouvrent qu'aux shinobi éprouvés.",
    npcName: "Scribe Jūrō",
    buildingId: "bibliotheque",
    unlockLevel: 14,
    requires: "q4-entrainement-sceau",
    objective: { kind: "exp_cumule", amount: 3000, label: "Gagner 3 000 exp" },
    rewards: { exp: 1500, ryo: 1200, itemId: "sceau-pierre" },
  },
  {
    id: "q8-veille-yuki",
    title: "La veille de Yuki",
    description: "Rin coordonne une opération secrète : prouvez votre maîtrise des invocations.",
    npcName: "Chūnin Rin",
    buildingId: "tour-missions",
    unlockLevel: 16,
    requires: "q3-tableau",
    objective: { kind: "invocations", amount: 10, label: "Réaliser 10 invocations" },
    rewards: { exp: 1100, ryo: 900 },
  },
  {
    id: "q9-tournoi-dojo",
    title: "Le tournoi du dōjō",
    description: "Gorō organise le tournoi annuel du village : la victoire sera éclatante.",
    npcName: "Maître Gorō",
    buildingId: "dojo",
    unlockLevel: 18,
    requires: "q6-lame-brume",
    objective: { kind: "victoires", amount: 20, label: "Remporter 20 entraînements" },
    rewards: { exp: 1600, ryo: 1400, itemId: "foulard-givre" },
  },
  {
    id: "q10-serment-kage",
    title: "Le serment du Kage",
    description: "Le village entier attend celui qui gravira les derniers échelons.",
    npcName: "Chūnin Rin",
    buildingId: "tour-missions",
    unlockLevel: 22,
    requires: "q8-veille-yuki",
    objective: { kind: "exp_cumule", amount: 8000, label: "Gagner 8 000 exp" },
    rewards: { exp: 3000, ryo: 2500 },
  },
  {
    id: "q11-ligue-ombres",
    title: "La Ligue des Ombres",
    description: "Les espions du village recrutent : les sceaux d'invocation sont de mise.",
    npcName: "Chūnin Rin",
    buildingId: "tour-missions",
    unlockLevel: 24,
    requires: "q10-serment-kage",
    objective: { kind: "invocations", amount: 15, label: "Invoquer 15 fois" },
    rewards: { exp: 3_500, ryo: 3_000, fragments: 60 },
  },
  {
    id: "q12-forge-legendes",
    title: "La forge des légendes",
    description: "Denbeï forge les armes des grands clans : prouvez votre valeur à la forge.",
    npcName: "Forgeron Denbeï",
    buildingId: "forge",
    unlockLevel: 26,
    requires: "q11-ligue-ombres",
    objective: { kind: "exp_cumule", amount: 12_000, label: "Gagner 12 000 exp" },
    rewards: { exp: 5_000, ryo: 4_000, itemId: "manteau-nuit" },
  },
  {
    id: "q13-duel-anbu",
    title: "Le duel de l'Anbu",
    description: "Gorō défie les meilleurs combattants : 30 victoires ne lui feront pas peur.",
    npcName: "Maître Gorō",
    buildingId: "dojo",
    unlockLevel: 28,
    requires: "q12-forge-legendes",
    objective: { kind: "victoires", amount: 30, label: "Remporter 30 combats" },
    rewards: { exp: 7_000, ryo: 5_000, fragments: 120 },
  },
  {
    id: "q14-voie-kage",
    title: "La voie du Kage",
    description: "Dernier serment : la perfection dans les mini-jeux, comme au sommet.",
    npcName: "Chūnin Rin",
    buildingId: "tour-missions",
    unlockLevel: 30,
    requires: "q13-duel-anbu",
    objective: { kind: "mini_jeux", amount: 12, label: "Réussir 12 mini-jeux" },
    rewards: { exp: 10_000, ryo: 8_000, fragments: 200, itemId: "talisman-kage" },
  },
];

export function findQuest(id: string): NpcQuest {
  const q = NPC_QUESTS.find((x) => x.id === id);
  if (!q) throw new Error(`Quête inconnue : ${id}`);
  return q;
}

// --- État des quêtes ---------------------------------------------------------

export interface QuestProgressState {
  /** Quêtes revendiquées. */
  completed: string[];
  /** Quêtes en cours : id -> progression sur l'objectif. */
  active: Record<string, number>;
  /** Compteurs globaux d'objectifs (toujours comptés, même sans quête active). */
  counters: {
    exp_cumule: number;
    victoires: number;
    invocations: number;
    mini_jeux: number;
    objectifs_evenement: number;
    convergences: number;
  };
}

export function createQuestProgress(): QuestProgressState {
  return {
    completed: [],
    active: {},
    counters: {
      exp_cumule: 0,
      victoires: 0,
      invocations: 0,
      mini_jeux: 0,
      objectifs_evenement: 0,
      convergences: 0,
    },
  };
}

export type QuestAvailability =
  | { status: "locked"; reason: "niveau" | "prerequis" }
  | { status: "available" }
  | { status: "active" }
  | { status: "completed" };

export function questAvailability(
  quest: NpcQuest,
  player: PlayerState,
  quests: QuestProgressState
): QuestAvailability {
  if (quests.completed.includes(quest.id)) return { status: "completed" };
  if (quests.active[quest.id] !== undefined) return { status: "active" };
  if (player.level < quest.unlockLevel) return { status: "locked", reason: "niveau" };
  if (quest.requires && !quests.completed.includes(quest.requires)) {
    return { status: "locked", reason: "prerequis" };
  }
  return { status: "available" };
}

/** Les compteurs cumulés rendent toute quête active immédiatement cohérente. */
export function questProgress(quest: NpcQuest, quests: QuestProgressState): number {
  const base = quests.counters[quest.objective.kind];
  if (quests.active[quest.id] === undefined) return 0;
  return Math.min(quest.objective.amount, base);
}

export function startQuest(quest: NpcQuest, quests: QuestProgressState): QuestProgressState {
  if (quests.completed.includes(quest.id) || quests.active[quest.id] !== undefined) {
    return quests;
  }
  return { ...quests, active: { ...quests.active, [quest.id]: 0 } };
}

export function isQuestComplete(quest: NpcQuest, quests: QuestProgressState): boolean {
  return (quests.counters[quest.objective.kind] ?? 0) >= quest.objective.amount;
}

/**
 * Enregistre un événement d'objectif (victoire, invocation, mini-jeu réussi).
 * Retourne la liste des quêtes actives devenues complètes.
 */
export type QuestCounterKind = keyof QuestProgressState["counters"];

export function recordQuestEvent(
  quests: QuestProgressState,
  kind: QuestCounterKind,
  amount = 1
): { quests: QuestProgressState; newlyComplete: string[] } {
  const counters = { ...quests.counters, [kind]: (quests.counters[kind] ?? 0) + amount };
  const newlyComplete: string[] = [];
  for (const id of Object.keys(quests.active)) {
    const q = NPC_QUESTS.find((x) => x.id === id);
    if (q && counters[q.objective.kind] >= q.objective.amount && !quests.completed.includes(id)) {
      newlyComplete.push(id);
    }
  }
  return { quests: { ...quests, counters }, newlyComplete };
}

export interface ClaimResult {
  quests: QuestProgressState;
  exp: number;
  ryo: number;
  itemId: string | null;
  fragments: number;
}

/** Revendique une quête terminée : retire des actives, verse les récompenses. */
export function claimQuest(
  quest: NpcQuest,
  quests: QuestProgressState,
  rewardMultiplier = 1
): ClaimResult {
  if (quests.completed.includes(quest.id)) {
    throw new Error("Quête déjà revendiquée.");
  }
  if (!isQuestComplete(quest, quests)) {
    throw new Error("Objectif de quête non atteint.");
  }
  const active = { ...quests.active };
  delete active[quest.id];
  return {
    quests: { ...quests, active, completed: [...quests.completed, quest.id] },
    exp: Math.floor(quest.rewards.exp * rewardMultiplier),
    ryo: Math.floor(quest.rewards.ryo * rewardMultiplier),
    itemId: quest.rewards.itemId ?? null,
    fragments: Math.floor((quest.rewards.fragments ?? 0) * rewardMultiplier),
  };
}

/** Récompense exp affichée dans l'interface (avant multiplicateur). */
export function questRewardPreview(quest: NpcQuest, multiplier: number): QuestRewards {
  return {
    exp: Math.floor(quest.rewards.exp * multiplier),
    ryo: Math.floor(quest.rewards.ryo * multiplier),
    itemId: quest.rewards.itemId,
    fragments: Math.floor((quest.rewards.fragments ?? 0) * multiplier),
  };
}

/** Exp restante pour le prochain niveau, pour l'affichage. */
export function expToNextLevel(player: PlayerState): { current: number; needed: number } {
  return { current: player.exp, needed: expForLevel(player.level) };
}
