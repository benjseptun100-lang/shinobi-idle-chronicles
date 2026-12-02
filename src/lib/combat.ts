/**
 * Shinobi - Idle Chronicles :: combats de missions.
 *
 * Module pur : affinités élémentaires, catalogue de missions rang D à S,
 * combats tour par tour (attaque, jutsu, concentration) et récompenses
 * avec bonus de première victoire. Aucune dépendance externe ; injectez
 * `rng` pour des combats déterministes et testables.
 */

import type { Element } from "./game.ts";
import type { EventBonuses } from "./events.ts";
import type { Stats } from "./rpg.ts";
import type { TeamSynergy } from "./ninja-progression.ts";

// ---------------------------------------------------------------------------
// Affinités élémentaires : feu > vent > terre > foudre > eau > feu
// ---------------------------------------------------------------------------

const BEATS: Record<Element, Element> = {
  feu: "vent",
  vent: "terre",
  terre: "foudre",
  foudre: "eau",
  eau: "feu",
};

export const AFFINITY_ADVANTAGE = 1.25;
export const AFFINITY_DISADVANTAGE = 0.8;

export function affinityMultiplier(
  attacker: Element | null,
  defender: Element | null
): number {
  if (!attacker || !defender) return 1;
  if (BEATS[attacker] === defender) return AFFINITY_ADVANTAGE;
  if (BEATS[defender] === attacker) return AFFINITY_DISADVANTAGE;
  return 1;
}

export function affinityLabel(
  attacker: Element | null,
  defender: Element | null
): "avantage" | "faiblesse" | "neutre" {
  const m = affinityMultiplier(attacker, defender);
  if (m > 1) return "avantage";
  if (m < 1) return "faiblesse";
  return "neutre";
}

export const ELEMENT_INFO: Record<Element, { kanji: string; color: string }> = {
  feu: { kanji: "炎", color: "#ef4444" },
  eau: { kanji: "水", color: "#38bdf8" },
  terre: { kanji: "土", color: "#d97706" },
  foudre: { kanji: "雷", color: "#facc15" },
  vent: { kanji: "風", color: "#2dd4bf" },
};

// ---------------------------------------------------------------------------
// Catalogue de missions
// ---------------------------------------------------------------------------

export type MissionRank = "D" | "C" | "B" | "A" | "S";

export const RANK_INFO: Record<MissionRank, { color: string; label: string }> = {
  D: { color: "#9ca3af", label: "Rang D" },
  C: { color: "#60a5fa", label: "Rang C" },
  B: { color: "#34d399", label: "Rang B" },
  A: { color: "#a78bfa", label: "Rang A" },
  S: { color: "#fbbf24", label: "Rang S" },
};

export interface Mission {
  id: string;
  name: string;
  description: string;
  rank: MissionRank;
  /** Niveau du joueur requis. */
  unlockLevel: number;
  enemy: {
    name: string;
    element: Element;
    glyph: string;
    /** Attaque de référence, telle que subie au niveau de déblocage de la
     * mission ; mise à l'échelle selon le niveau du joueur (voir
     * `missionScale`).
     */
    atk: number;
    /**
     * Points de vie de référence, tels qu'affichés au niveau de déblocage ;
     * mis à l'échelle selon le niveau du joueur (voir `missionScale`).
     */
    hp: number;
  };
  /** Récompenses de base ; la première victoire les double. */
  rewards: { exp: number; ryo: number; fragments: number };
}

export const MISSIONS: Mission[] = [
  {
    id: "m1-patrouille",
    name: "Patrouille aux portes",
    description: "Des rônins rôdent autour du village la nuit.",
    rank: "D",
    unlockLevel: 1,
    enemy: { name: "Bandit des Chemins", element: "terre", glyph: "敵", atk: 11, hp: 500 },
    rewards: { exp: 40, ryo: 60, fragments: 4 },
  },
  {
    id: "m2-recoltes",
    name: "Le voleur de récoltes",
    description: "Quelqu'un pille les greniers du village à la tombée de la nuit.",
    rank: "D",
    unlockLevel: 3,
    enemy: { name: "Rônin Affamé", element: "vent", glyph: "餓", atk: 15, hp: 600 },
    rewards: { exp: 90, ryo: 110, fragments: 6 },
  },
  {
    id: "m3-escorte",
    name: "Escorte de marchand",
    description: "Le convoi de Denbeï doit franchir la passe sans encombre.",
    rank: "C",
    unlockLevel: 6,
    enemy: { name: "Brigand au Kabuto", element: "foudre", glyph: "賊", atk: 22, hp: 800 },
    rewards: { exp: 180, ryo: 200, fragments: 8 },
  },
  {
    id: "m4-pont",
    name: "Le pont maudit",
    description: "Une créature bloque le seul pont vers la ville marchande.",
    rank: "C",
    unlockLevel: 9,
    enemy: { name: "Chimère des Marais", element: "eau", glyph: "妖", atk: 26, hp: 850 },
    rewards: { exp: 280, ryo: 320, fragments: 10 },
  },
  {
    id: "m5-ombre",
    name: "Nuit du Clan Ombre",
    description: "Un shinobi renégat sème le chaos dans les rues basses.",
    rank: "B",
    unlockLevel: 13,
    enemy: { name: "Shinobi Renégat", element: "foudre", glyph: "忍", atk: 36, hp: 1250 },
    rewards: { exp: 450, ryo: 480, fragments: 14 },
  },
  {
    id: "m6-repaire",
    name: "Le repaire des brigands",
    description: "Le camp retranché des Hommes-Masques attend un assaut direct.",
    rank: "B",
    unlockLevel: 17,
    enemy: { name: "Ôni à Deux Lames", element: "feu", glyph: "鬼", atk: 46, hp: 1500 },
    rewards: { exp: 650, ryo: 700, fragments: 18 },
  },
  {
    id: "m7-garde",
    name: "La garde du Seigneur",
    description: "Un samouraï corrompu terrorise les paysans du fief voisin.",
    rank: "A",
    unlockLevel: 22,
    enemy: { name: "Samouraï Corrompu", element: "terre", glyph: "侍", atk: 56, hp: 2100 },
    rewards: { exp: 1000, ryo: 1100, fragments: 24 },
  },
  {
    id: "m8-demon",
    name: "Le démon du Mont Kuroi",
    description: "Le sceau faiblit : Sōma s'éveille, et le village regarde vers vous.",
    rank: "S",
    unlockLevel: 30,
    enemy: { name: "Sōma, le Démon Scellé", element: "feu", glyph: "魔", atk: 92, hp: 6500 },
    rewards: { exp: 2000, ryo: 2400, fragments: 40 },
  },
  {
    id: "m9-sceau",
    name: "Le gardien du sceau sacré",
    description: "Un ancien gardien veille sur le sceau du village depuis des siècles.",
    rank: "S",
    unlockLevel: 32,
    enemy: { name: "Gardien du Sceau", element: "eau", glyph: "結", atk: 96, hp: 7400 },
    rewards: { exp: 2400, ryo: 2600, fragments: 45 },
  },
  {
    id: "m10-kage",
    name: "Le Kage des Ombres",
    description: "La légende du village sort de l'ombre. Seul un vrai Kage peut l'arrêter.",
    rank: "S",
    unlockLevel: 34,
    enemy: { name: "Kage des Ombres", element: "vent", glyph: "影", atk: 104, hp: 9500 },
    rewards: { exp: 3000, ryo: 3600, fragments: 60 },
  },
  {
    id: "t1-epreuve-brasier",
    name: "Épreuve du Kage I : le Brasier",
    description:
      "Au sommet du Mont Kuroi, l'écho de Sōma rallume ses flammes. Première des trois épreuves du Kage.",
    rank: "S",
    unlockLevel: 36,
    enemy: { name: "Écho de Sōma", element: "feu", glyph: "焔", atk: 112, hp: 9500 },
    rewards: { exp: 3600, ryo: 4200, fragments: 80 },
  },
  {
    id: "t2-epreuve-reflet",
    name: "Épreuve du Kage II : le Reflet",
    description:
      "Le lac sacré renvoie votre propre image corrompue par l'ombre du Gardien. Deuxième épreuve du Kage.",
    rank: "S",
    unlockLevel: 38,
    enemy: { name: "Ombre du Gardien", element: "eau", glyph: "映", atk: 134, hp: 12700 },
    rewards: { exp: 4300, ryo: 5000, fragments: 95 },
  },
  {
    id: "t3-epreuve-kage",
    name: "Épreuve du Kage III : le Sommet",
    description:
      "Le spectre du Kage des Ombres vous attend au sommet du village. La dernière épreuve couronne les légendes.",
    rank: "S",
    unlockLevel: 40,
    enemy: { name: "Spectre du Kage", element: "vent", glyph: "覇", atk: 152, hp: 14600 },
    rewards: { exp: 5200, ryo: 6000, fragments: 115 },
  },
];

export function findMission(id: string): Mission {
  const m = MISSIONS.find((x) => x.id === id);
  if (!m) throw new Error(`Mission inconnue : ${id}`);
  return m;
}

// ---------------------------------------------------------------------------
// État de combat
// ---------------------------------------------------------------------------

export interface Fighter {
  name: string;
  hp: number;
  hpMax: number;
  atk: number;
  element: Element | null;
  chakra: number;
  chakraMax: number;
  /** Jutsu signature (joueur uniquement, si un ninja mène l'équipe). */
  jutsu: { name: string; multiplier: number; chakraCost: number } | null;
}

export type CombatAction =
  | "attaque"
  | "jutsu"
  | "concentration"
  | "soin"
  | "esquive"
  | "assaut";

export interface CombatState {
  missionId: string;
  player: Fighter;
  enemy: Fighter;
  turn: number;
  status: "active" | "victory" | "defeat";
  /** Garde active : le prochain coup ennemi est réduit de moitié. */
  guard: boolean;
  /** Sutras de soin restants (2 par combat). */
  healUses: number;
  /** Esquive active : 60 % de chance d'éviter le prochain coup ennemi. */
  dodgeActive: boolean;
  /** Assaut de groupe déjà utilisé. */
  assaultUsed: boolean;
  /** Taille du groupe actif (1 à 3). */
  teamSize: number;
  /** Journal des actions, du plus récent au plus ancien. */
  log: string[];
}

export interface CreateCombatOptions {
  mission: Mission;
  playerLevel: number;
  stats: Stats;
  /** Ninja de tête : élément et jutsu utilisés au combat. */
  lead: { name: string; element: Element; jutsu: { name: string; multiplier: number; chakraCost: number } } | null;
  /** Taille du groupe actif (le meneur compte pour un). */
  teamSize?: number;
  /** Synergie du groupe actif (issue de `teamSynergy`). */
  synergy?: TeamSynergy;
}

// ---------------------------------------------------------------------------
// Mise à l'échelle des missions
// ---------------------------------------------------------------------------

/**
 * Niveau du dernier rang (Kage) : sert de plafond au terme quadratique de la
 * courbe de mise à l'échelle. Au-delà, la puissance du joueur redevient
 * linéaire (les bonus de rang sont tous acquis) et la courbe ennemie le
 * redevient aussi, légèrement en dessous : progresser finit toujours par payer.
 */
const RANK_CAP_LEVEL = 40;

/**
 * Courbe de mise à l'échelle d'une mission selon le niveau du joueur.
 *
 * Les statistiques de référence d'une mission sont celles qu'elle présente au
 * niveau exact de son déblocage. Quand le joueur progresse, l'ennemi suit une
 * courbe linéaire (comme les statistiques du joueur) augmentée d'un terme
 * quadratique saturé à `RANK_CAP_LEVEL`, qui épouse les bonus cumulés de rang,
 * d'équipement et de ninjas du joueur : une vieille mission reste un défi
 * au lieu de devenir triviale, sans jamais devenir injouable.
 */
export function missionScale(playerLevel: number, unlockLevel: number): { hp: number; atk: number } {
  const curve = (linear: number, quad: number, level: number): number =>
    1 + linear * level + quad * Math.min(level, RANK_CAP_LEVEL) ** 2;
  const hp = curve(0.05, 0.0012, playerLevel) / curve(0.05, 0.0012, unlockLevel);
  const atk = curve(0.04, 0.0009, playerLevel) / curve(0.04, 0.0009, unlockLevel);
  return { hp, atk };
}

/**
 * Prépare un combat : statistiques du joueur (issues de `computeStats`)
 * converties en points de combat, ennemi mis à l'échelle du niveau.
 */
export function createCombat(opts: CreateCombatOptions): CombatState {
  const { mission, playerLevel, stats, lead } = opts;
  const teamSize = Math.max(1, Math.min(3, opts.teamSize ?? 1));
  const synergy = opts.synergy ?? { distinctElements: 1, atkMultiplier: 1, hpMultiplier: 1 };
  const player: Fighter = {
    name: "Vous",
    hpMax: Math.floor((60 + stats.endurance * 6 + playerLevel * 10) * synergy.hpMultiplier),
    hp: 0,
    atk: Math.floor(stats.force * 1.8 * synergy.atkMultiplier),
    element: lead?.element ?? null,
    chakraMax: 40 + stats.chakra * 2,
    chakra: 0,
    jutsu: lead?.jutsu ?? null,
  };
  player.hp = player.hpMax;
  player.chakra = player.chakraMax;

  const scale = missionScale(playerLevel, mission.unlockLevel);
  const enemy: Fighter = {
    name: mission.enemy.name,
    hpMax: Math.floor(mission.enemy.hp * scale.hp),
    hp: 0,
    atk: Math.floor(mission.enemy.atk * scale.atk),
    element: mission.enemy.element,
    chakraMax: 0,
    chakra: 0,
    jutsu: null,
  };
  enemy.hp = enemy.hpMax;

  return {
    missionId: mission.id,
    player,
    enemy,
    turn: 1,
    status: "active",
    guard: false,
    healUses: 2,
    dodgeActive: false,
    assaultUsed: false,
    teamSize,
    log: [
      `Mission « ${mission.name} » (${RANK_INFO[mission.rank].label}) : ${mission.enemy.name} apparaît.`,
    ],
  };
}

/** Variance uniforme de ±10 %. */
function variance(rng: () => number): number {
  return 0.9 + rng() * 0.2;
}

export interface TurnResult {
  state: CombatState;
  /** Dégâts infligés par le joueur, par le jutsu éventuel. */
  playerDamage: number;
  enemyDamage: number;
  jutsuUsed: boolean;
}

/**
 * Résout un tour complet : action du joueur puis riposte de l'ennemi
 * (s'il survit). Déterministe si `rng` est fourni.
 */
export function resolveTurn(
  combat: CombatState,
  action: CombatAction,
  rng: () => number = Math.random
): TurnResult {
  if (combat.status !== "active") {
    return { state: combat, playerDamage: 0, enemyDamage: 0, jutsuUsed: false };
  }
  let s: CombatState = { ...combat, player: { ...combat.player }, enemy: { ...combat.enemy }, log: [...combat.log] };
  let playerDamage = 0;
  let jutsuUsed = false;

  // --- Action du joueur ---
  if (action === "concentration") {
    const gain = Math.floor(s.player.chakraMax * 0.35);
    s.player.chakra = Math.min(s.player.chakraMax, s.player.chakra + gain);
    s.guard = true;
    s.log.unshift(`Vous vous concentrez : +${gain} chakra, garde levée.`);
  } else if (action === "soin") {
    if (s.healUses <= 0) {
      s.log.unshift("Plus aucun sutra de soin : le tour est perdu.");
    } else {
      s.healUses -= 1;
      const heal = Math.floor(s.player.hpMax * 0.3);
      s.player.hp = Math.min(s.player.hpMax, s.player.hp + heal);
      s.log.unshift(`Sutra de soin : +${heal} PV (${s.healUses} restant(s)).`);
    }
  } else if (action === "esquive") {
    s.dodgeActive = true;
    s.log.unshift("Posture d'esquive : la prochaine frappe a 60 % de chances d'échouer.");
  } else if (action === "assaut") {
    if (s.assaultUsed || s.teamSize < 2) {
      s.log.unshift(
        s.teamSize < 2
          ? "Aucun partenaire dans le groupe : attaque simple à la place."
          : "Assaut de groupe déjà utilisé : attaque simple à la place."
      );
      playerDamage = Math.floor(s.player.atk * variance(rng) * affinityMultiplier(s.player.element, s.enemy.element));
      s.enemy.hp = Math.max(0, s.enemy.hp - playerDamage);
      s.log.unshift(`Vous frappez : ${playerDamage} dégâts.`);
      if (s.enemy.hp === 0) {
        s = { ...s, status: "victory" };
        s.log.unshift(`${s.enemy.name} est vaincu ! Mission accomplie.`);
        return { state: s, playerDamage, enemyDamage: 0, jutsuUsed };
      }
    } else {
      s.assaultUsed = true;
      const companions = s.teamSize - 1;
      const affinity = affinityMultiplier(s.player.element, s.enemy.element);
      playerDamage = Math.floor(s.player.atk * 0.6 * companions * variance(rng) * affinity);
      s.enemy.hp = Math.max(0, s.enemy.hp - playerDamage);
      s.log.unshift(
        `Assaut de groupe (${companions} partenaire(s)) : ${playerDamage} dégâts !`
      );
      if (s.enemy.hp === 0) {
        s = { ...s, status: "victory" };
        s.log.unshift(`${s.enemy.name} est vaincu ! Mission accomplie.`);
        return { state: s, playerDamage, enemyDamage: 0, jutsuUsed };
      }
    }
  } else {
    const useJutsu =
      action === "jutsu" && s.player.jutsu !== null && s.player.chakra >= s.player.jutsu.chakraCost;
    jutsuUsed = useJutsu;
    const affinity = affinityMultiplier(s.player.element, s.enemy.element);
    if (useJutsu && s.player.jutsu) {
      playerDamage = Math.floor(s.player.atk * s.player.jutsu.multiplier * variance(rng) * affinity);
      s.player.chakra -= s.player.jutsu.chakraCost;
      s.log.unshift(`${s.player.jutsu.name} ! ${playerDamage} dégâts.`);
    } else {
      if (action === "jutsu") {
        s.log.unshift("Chakra insuffisant : attaque simple à la place.");
      }
      playerDamage = Math.floor(s.player.atk * variance(rng) * affinity);
      s.log.unshift(`Vous frappez : ${playerDamage} dégâts.`);
    }
    s.enemy.hp = Math.max(0, s.enemy.hp - playerDamage);
    s.guard = false;
    if (s.enemy.hp === 0) {
      s = { ...s, status: "victory" };
      s.log.unshift(`${s.enemy.name} est vaincu ! Mission accomplie.`);
      return { state: s, playerDamage, enemyDamage: 0, jutsuUsed };
    }
  }

  // --- Riposte de l'ennemi ---
  const enemyAffinity = affinityMultiplier(s.enemy.element, s.player.element);
  let enemyDamage = Math.floor(s.enemy.atk * variance(rng) * enemyAffinity);
  if (s.guard) {
    enemyDamage = Math.floor(enemyDamage / 2);
  }
  if (s.dodgeActive) {
    if (rng() < 0.6) {
      enemyDamage = 0;
      s.log.unshift(`${s.enemy.name} riposte : esquivé !`);
    } else {
      s.log.unshift(`${s.enemy.name} riposte : ${enemyDamage} dégâts (esquive manquée).`);
    }
  } else {
    s.log.unshift(
      s.guard
        ? `${s.enemy.name} riposte : ${enemyDamage} dégâts (garde).`
        : `${s.enemy.name} riposte : ${enemyDamage} dégâts.`
    );
  }
  s.player.hp = Math.max(0, s.player.hp - enemyDamage);
  s.guard = false;
  s.dodgeActive = false;
  s.turn += 1;
  if (s.player.hp === 0) {
    s = { ...s, status: "defeat" };
    s.log.unshift("Vous vous écroulez… La mission échoue.");
  }
  return { state: s, playerDamage, enemyDamage, jutsuUsed };
}

// ---------------------------------------------------------------------------
// Récompenses
// ---------------------------------------------------------------------------

export interface MissionRewards {
  exp: number;
  ryo: number;
  fragments: number;
  firstClear: boolean;
}

/**
 * Récompenses d'une mission remportée : la première victoire double les
 * gains ; les suivantes appliquent le multiplicateur de bâtiment
 * (Tour des Missions).
 */
export function missionRewards(
  mission: Mission,
  cleared: string[],
  rewardMultiplier = 1,
  eventBonus: EventBonuses = {}
): MissionRewards {
  const firstClear = !cleared.includes(mission.id);
  const factor = firstClear ? 2 : 1;
  return {
    exp: Math.floor(
      mission.rewards.exp * factor * rewardMultiplier * (1 + (eventBonus.expPct ?? 0) / 100)
    ),
    ryo: Math.floor(
      mission.rewards.ryo * factor * rewardMultiplier * (1 + (eventBonus.ryoPct ?? 0) / 100)
    ),
    fragments: Math.floor(
      mission.rewards.fragments * factor * (1 + (eventBonus.fragmentsPct ?? 0) / 100)
    ),
    firstClear,
  };
}

// ---------------------------------------------------------------------------
// Résolution automatique (mode vitesse)
// ---------------------------------------------------------------------------

/** Rapport de résolution automatique d'un combat entier. */
export interface AutoReport {
  /** État final du combat (victoire ou défaite). */
  state: CombatState;
  /** Tours joués. */
  turns: number;
  /** Dégâts totaux infligés à l'ennemi. */
  playerDamage: number;
  /** Dégâts totaux subis par le joueur. */
  enemyDamage: number;
  /** Nombre de jutsu employés. */
  jutsuCount: number;
  /** Chronologie des actions choisies, tour par tour. */
  actions: CombatAction[];
}

/**
 * Politique de combat automatique : soin quand la situation est critique,
 * assaut de groupe dès le premier tour si des partenaires sont présents,
 * jutsu dès que le chakra le permet, concentration pour recharger, attaque
 * sinon. Déterministe si `rng` est fourni.
 */
function autoActionFor(s: CombatState): CombatAction {
  const hpPct = s.player.hp / s.player.hpMax;
  if (hpPct <= 0.35 && s.healUses > 0) return "soin";
  if (!s.assaultUsed && s.teamSize >= 2 && s.turn === 0) return "assaut";
  if (s.player.jutsu !== null && s.player.chakra >= s.player.jutsu.chakraCost) return "jutsu";
  if (s.player.jutsu !== null && s.player.chakra < s.player.jutsu.chakraCost) return "concentration";
  return "attaque";
}

/**
 * Résout un combat entier sans intervention du joueur et produit un rapport
 * détaillé. Garde-fou : 200 tours au maximum. Déterministe si `rng` est fourni.
 */
export function autoResolveCombat(combat: CombatState, rng: () => number = Math.random): AutoReport {
  let s = combat;
  let playerDamage = 0;
  let enemyDamage = 0;
  let jutsuCount = 0;
  const actions: CombatAction[] = [];
  let safety = 0;
  while (s.status === "active" && safety < 200) {
    const action = autoActionFor(s);
    const r = resolveTurn(s, action, rng);
    s = r.state;
    playerDamage += r.playerDamage;
    enemyDamage += r.enemyDamage;
    if (r.jutsuUsed) jutsuCount += 1;
    actions.push(action);
    safety += 1;
  }
  return { state: s, turns: s.turn, playerDamage, enemyDamage, jutsuCount, actions };
}
