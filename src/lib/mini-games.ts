/**
 * Shinobi - Idle Chronicles :: mini-jeux ninja.
 *
 * Règles de scoring pures et déterministes : chaque mini-jeu convertit
 * une performance brute en récompenses (exp, ryō), avec un bonus de
 * difficulté croissant selon le niveau du joueur. Les records sont
 * conservés par mini-jeu dans la sauvegarde.
 */

import type { PlayerState } from "./game.ts";

export type MiniGameId = "reflexe" | "sceau" | "shuriken" | "parade" | "pont" | "enigme";

export interface MiniGameDef {
  id: MiniGameId;
  name: string;
  description: string;
}

export const MINI_GAMES: MiniGameDef[] = [
  {
    id: "reflexe",
    name: "Réflexe",
    description: "Touchez le sceau dès qu'il s'embrase : la rapidité paie en ryō.",
  },
  {
    id: "sceau",
    name: "Sceau du parchemin",
    description: "Mémorisez et reproduisez la suite de signes du parchemin.",
  },
  {
    id: "shuriken",
    name: "Lancer de shuriken",
    description: "Visez les cibles qui apparaissent : chaque toucher compte.",
  },
  {
    id: "parade",
    name: "Parade du sabre",
    description: "Bloquez les frappes au bon moment : la précision rapporte.",
  },
  {
    id: "pont",
    name: "Pont de corde",
    description: "Lâchez la corde quand le curseur est dans la zone verte.",
  },
  {
    id: "enigme",
    name: "Énigme du Sage",
    description: "5 questions sur le village caché : chaque bonne réponse paie en exp et ryō.",
  },
];

/** Bonus de difficulté : +5 % de récompenses par niveau du joueur. */
export function difficultyBonus(player: PlayerState): number {
  return 1 + player.level * 0.05;
}

export interface Reward {
  exp: number;
  ryo: number;
  /** Vrai si la partie compte comme réussie (pour les objectifs de quêtes). */
  success: boolean;
}

// ---------------------------------------------------------------------------
// Réflexe : temps de réaction en millisecondes
// ---------------------------------------------------------------------------

/** Seuil de réussite : 400 ms ou moins. */
export const REFLEXE_SUCCESS_MS = 400;

export function reflexeReward(player: PlayerState, reactionMs: number): Reward {
  const bonus = difficultyBonus(player);
  if (reactionMs <= 0) return { exp: 0, ryo: 0, success: false };
  if (reactionMs > REFLEXE_SUCCESS_MS) {
    return { exp: 0, ryo: Math.max(5, Math.floor(30 * bonus)), success: false };
  }
  // Plus la réaction est rapide, plus le gain monte (plancher 5 ms).
  const speed = Math.max(5, reactionMs);
  const ryo = Math.floor((90 - speed / 5) * bonus);
  return { exp: Math.floor(15 * bonus), ryo: Math.max(10, ryo), success: true };
}

// ---------------------------------------------------------------------------
// Sceau du parchemin : longueur de la séquence reproduite sans erreur
// ---------------------------------------------------------------------------

export const SCEAU_MIN_LENGTH = 3;

export function sceauReward(player: PlayerState, sequenceLength: number): Reward {
  const bonus = difficultyBonus(player);
  if (sequenceLength < SCEAU_MIN_LENGTH) {
    return { exp: 0, ryo: 0, success: false };
  }
  const exp = Math.floor(25 * sequenceLength * bonus);
  const ryo = Math.floor(12 * sequenceLength * bonus);
  return { exp, ryo, success: true };
}

// ---------------------------------------------------------------------------
// Lancer de shuriken : cibles touchées et manquées en 20 secondes
// ---------------------------------------------------------------------------

export const SHURIKEN_DURATION_MS = 20_000;

export function shurikenReward(player: PlayerState, hits: number, misses: number): Reward {
  const bonus = difficultyBonus(player);
  const net = Math.max(0, hits - 2 * misses);
  if (net <= 0) return { exp: 0, ryo: Math.max(5, Math.floor(10 * bonus)), success: false };
  return {
    exp: Math.floor(18 * net * bonus),
    ryo: Math.floor(14 * net * bonus),
    success: hits >= 5,
  };
}

// ---------------------------------------------------------------------------
// Parade du sabre : frappes bloquées et manquées
// ---------------------------------------------------------------------------

export function paradeReward(player: PlayerState, blocks: number, missed: number): Reward {
  const bonus = difficultyBonus(player);
  const total = blocks + missed;
  if (total === 0) return { exp: 0, ryo: 0, success: false };
  const precision = blocks / total;
  if (precision < 0.5) {
    return { exp: 0, ryo: Math.max(5, Math.floor(10 * bonus)), success: false };
  }
  const exp = Math.floor((20 * blocks + 30 * Math.floor(precision * 10)) * bonus);
  const ryo = Math.floor((15 * blocks + 20 * Math.floor(precision * 10)) * bonus);
  return { exp, ryo, success: precision >= 0.6 };
}

// ---------------------------------------------------------------------------
// Pont de corde : essais réussis (zone verte) sur PONT_ROUNDS essais
// ---------------------------------------------------------------------------

export const PONT_ROUNDS = 5;

export function pontReward(player: PlayerState, successes: number, attempts: number): Reward {
  const bonus = difficultyBonus(player);
  if (attempts <= 0) return { exp: 0, ryo: 0, success: false };
  const precision = successes / attempts;
  if (precision < 0.4) {
    return { exp: 0, ryo: Math.max(5, Math.floor(10 * bonus)), success: false };
  }
  return {
    exp: Math.floor((15 * successes + 25 * Math.floor(precision * 10)) * bonus),
    ryo: Math.floor((12 * successes + 15 * Math.floor(precision * 10)) * bonus),
    success: successes >= 3,
  };
}

// ---------------------------------------------------------------------------
// Énigme du Sage : bonnes réponses sur ENIGME_ROUNDS questions
// ---------------------------------------------------------------------------

export const ENIGME_ROUNDS = 5;

export interface EnigmeQuestion {
  q: string;
  answers: string[];
  /** Index de la bonne réponse dans `answers`. */
  correct: number;
}

/** Banque de questions (lore du jeu) ; ENIGME_ROUNDS tirées au sort par partie. */
export const ENIGME_POOL: EnigmeQuestion[] = [
  { q: "Quel élément bat le feu ?", answers: ["L'eau", "Le vent", "La terre", "La foudre"], correct: 1 },
  { q: "Combien d'éveils un ninja peut-il atteindre au-delà de 5★ ?", answers: ["1", "2", "3", "5"], correct: 2 },
  { q: "Quelle ressource sert à évoluer un ninja ?", answers: ["Les ryō seuls", "Fragments et ryō", "L'exp seule", "Les records"], correct: 1 },
  { q: "Combien de missions le village compte-t-il ?", answers: ["5", "8", "10", "14"], correct: 2 },
  { q: "Quel rang succède à Jōnin ?", answers: ["Genin", "Chūnin", "Anbu", "Kage"], correct: 2 },
  { q: "Combien de paliers de talents possède un ninja ?", answers: ["3", "4", "5", "7"], correct: 2 },
  { q: "Quelle invocation garantit un SSR à la pitié ?", answers: ["Simple", "x10", "Les deux", "Aucune"], correct: 2 },
  { q: "Combien d'emplacements d'équipement existe-t-il ?", answers: ["2", "3", "4", "6"], correct: 2 },
];

/**
 * Récompense de l'énigme : `correct` bonnes réponses sur `total` questions.
 * Succès à partir de 3/5 (compte pour les objectifs de quêtes).
 */
export function enigmeReward(player: PlayerState, correct: number, total: number): Reward {
  const bonus = difficultyBonus(player);
  if (total <= 0) return { exp: 0, ryo: 0, success: false };
  const precision = Math.max(0, correct) / total;
  if (precision < 0.4) {
    return { exp: 0, ryo: Math.max(5, Math.floor(10 * bonus)), success: false };
  }
  return {
    exp: Math.floor((20 * correct + 25 * Math.floor(precision * 10)) * bonus),
    ryo: Math.floor((15 * correct + 10 * Math.floor(precision * 10)) * bonus),
    success: correct >= 3,
  };
}

// ---------------------------------------------------------------------------
// Records
// ---------------------------------------------------------------------------

export type BestScores = Partial<Record<MiniGameId, number>>;

/**
 * Plus haut score : la convention de score dépend du jeu
 * (ms pour le Réflexe, où plus bas = mieux ; les autres : plus haut = mieux).
 */
export function updateBestScore(
  best: BestScores,
  id: MiniGameId,
  score: number
): { best: BestScores; isRecord: boolean } {
  const current = best[id];
  if (id === "reflexe") {
    const isRecord = current === undefined || score < current;
    return { best: isRecord ? { ...best, [id]: score } : best, isRecord };
  }
  const isRecord = current === undefined || score > current;
  return { best: isRecord ? { ...best, [id]: score } : best, isRecord };
}

/** Récompense d'un mini-jeu terminé, identifiée par son id. */
export function miniGameReward(
  player: PlayerState,
  id: MiniGameId,
  score: number,
  secondary = 0
): Reward {
  switch (id) {
    case "reflexe":
      return reflexeReward(player, score);
    case "sceau":
      return sceauReward(player, score);
    case "shuriken":
      return shurikenReward(player, score, secondary);
    case "parade":
      return paradeReward(player, score, secondary);
    case "pont":
      return pontReward(player, score, secondary);
    case "enigme":
      return enigmeReward(player, score, secondary);
  }
}
