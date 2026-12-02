/**
 * Shinobi - Idle Chronicles :: boss de fin de chapitre.
 *
 * Chaque chapitre du scénario possède son gardien : un combat jouable,
 * ouvert une fois le chapitre terminé, qui ne tombe qu'une seule fois.
 * Les statistiques de référence suivent la courbe des missions (voir
 * `missionScale` dans combat.ts). Module pur et testable.
 */

import { MISSIONS, type Mission, type MissionRank } from "./combat.ts";
import { STORY_CHAPTERS, isStoryChapterComplete, type StoryState } from "./story-chapters.ts";

export interface StoryBoss {
  id: string;
  /** Chapitre gardé par ce boss. */
  chapterId: string;
  name: string;
  description: string;
  rank: MissionRank;
  /** Niveau du joueur requis pour l'affronter. */
  unlockLevel: number;
  enemy: {
    name: string;
    element: "feu" | "eau" | "vent" | "terre" | "foudre";
    glyph: string;
    /** Attaque de référence au niveau de déblocage (courbe des missions). */
    atk: number;
    /** Points de vie de référence au niveau de déblocage. */
    hp: number;
  };
  /** Récompenses versées une seule fois, à la victoire. */
  rewards: { exp: number; ryo: number; fragments: number };
}

/** Catalogue des gardiens de chapitre, dans l'ordre des chapitres. */
export const STORY_BOSSES: StoryBoss[] = [
  {
    id: "boss-ch1-kodama",
    chapterId: "ch1-eveil-feuille",
    name: "Kodama des Racines",
    description:
      "L'esprit rancunier du vieux chêne s'est éveillé : Gorō vous demande de l'apaiser avant qu'il n'étouffe le village.",
    rank: "C",
    unlockLevel: 4,
    enemy: { name: "Kodama des Racines", element: "terre", glyph: "樹", atk: 18, hp: 750 },
    rewards: { exp: 300, ryo: 350, fragments: 20 },
  },
  {
    id: "boss-ch2-marchand",
    chapterId: "ch2-caravane-brumes",
    name: "Le Marchand des Brumes",
    description:
      "L'illusionniste qui dépouille les caravanes depuis le fond du brouillard. Ses pièces de monnaie sonnent comme des lames.",
    rank: "B",
    unlockLevel: 10,
    enemy: { name: "Marchand des Brumes", element: "eau", glyph: "霧", atk: 30, hp: 1100 },
    rewards: { exp: 500, ryo: 550, fragments: 30 },
  },
  {
    id: "boss-ch3-hanzo",
    chapterId: "ch3-silence-forge",
    name: "Hanzō, Maître de la Forge",
    description:
      "Le maître-forge n'a plus forgé depuis l'incendie, et il ne supporte pas qu'on vienne briser son silence.",
    rank: "A",
    unlockLevel: 18,
    enemy: { name: "Hanzō le Muet", element: "feu", glyph: "鍛", atk: 50, hp: 1800 },
    rewards: { exp: 1100, ryo: 1200, fragments: 50 },
  },
  {
    id: "boss-ch4-pretresse",
    chapterId: "ch4-cendres-sanctuaire",
    name: "La Prêtresse des Cendres",
    description:
      "Gardienne fanatique du sanctuaire brûlé, elle veille sur les cendres et refuse qu'on remette le feu sacré.",
    rank: "A",
    unlockLevel: 26,
    enemy: { name: "Prêtresse des Cendres", element: "vent", glyph: "灰", atk: 72, hp: 3200 },
    rewards: { exp: 1900, ryo: 2100, fragments: 75 },
  },
  {
    id: "boss-ch5-gardien",
    chapterId: "ch5-aube-dernier-sceau",
    name: "Le Gardien du Dernier Sceau",
    description:
      "L'ultime sentinelle du scénario, foudre en main, se dresse entre l'aube et le dernier sceau.",
    rank: "S",
    unlockLevel: 33,
    enemy: { name: "Gardien du Dernier Sceau", element: "foudre", glyph: "封", atk: 100, hp: 8200 },
    rewards: { exp: 4200, ryo: 4800, fragments: 120 },
  },
];

export function findStoryBoss(id: string): StoryBoss | null {
  return STORY_BOSSES.find((b) => b.id === id) ?? null;
}

/** Chapitre gardé par un boss. */
export function chapterOfBoss(boss: StoryBoss) {
  const chapter = STORY_CHAPTERS.find((c) => c.id === boss.chapterId);
  if (!chapter) throw new Error("Chapitre de boss inconnu : " + boss.chapterId);
  return chapter;
}

/** Adapte un boss au format Mission pour l'arène de combat. */
export function bossMission(boss: StoryBoss): Mission {
  return {
    id: boss.id,
    name: boss.name,
    description: boss.description,
    rank: boss.rank,
    unlockLevel: boss.unlockLevel,
    enemy: { ...boss.enemy },
    rewards: { ...boss.rewards },
  };
}

export type BossAvailability =
  | { status: "locked-chapter" }
  | { status: "locked-level" }
  | { status: "defeated" }
  | { status: "available" };

/**
 * Disponibilité d'un boss : son chapitre doit être terminé, le niveau
 * requis atteint, et le boss pas encore vaincu.
 */
export function bossAvailability(
  boss: StoryBoss,
  story: StoryState,
  level: number
): BossAvailability {
  const chapter = chapterOfBoss(boss);
  if (!isStoryChapterComplete(chapter, story)) return { status: "locked-chapter" };
  if (story.bossesDefeated.includes(boss.id)) return { status: "defeated" };
  if (level < boss.unlockLevel) return { status: "locked-level" };
  return { status: "available" };
}

/** Mission régulière ou boss de chapitre, pour l'affichage de l'arène. */
export function findMissionOrBoss(id: string): Mission {
  const mission = MISSIONS.find((m) => m.id === id);
  if (mission) return mission;
  const boss = findStoryBoss(id);
  if (boss) return bossMission(boss);
  throw new Error("Mission ou boss inconnu : " + id);
}
