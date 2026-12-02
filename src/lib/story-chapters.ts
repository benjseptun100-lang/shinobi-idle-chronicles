/**
 * Shinobi - Idle Chronicles :: quêtes de scénario à chapitres.
 *
 * Chronique narrative du village : cinq chapitres de trois quêtes, strictement
 * séquentielles, dont les objectifs se mesurent sur les compteurs de jeu
 * (expérience, victoires, invocations, mini-jeux) depuis le démarrage de la
 * quête. Chaque chapitre terminé verse un bonus de fragments d'invocation.
 * Module pur et testable.
 */

/** Compteurs de jeu exploitables par les objectifs de scénario. */
export type StoryCounterKind = "exp_cumule" | "victoires" | "invocations" | "mini_jeux";

export interface StoryObjective {
  kind: StoryCounterKind;
  amount: number;
  label: string;
}

export interface StoryQuest {
  id: string;
  title: string;
  /** Récit court affiché avec la quête. */
  narrative: string;
  objective: StoryObjective;
  rewards: { exp: number; ryo: number; fragments: number };
}

export interface StoryChapter {
  id: string;
  title: string;
  /** Résumé narratif du chapitre. */
  summary: string;
  /** Niveau du joueur requis pour débuter le chapitre. */
  unlockLevel: number;
  /** Bonus de fragments versé à la complétion du chapitre. */
  completionFragments: number;
  quests: StoryQuest[];
}

export const STORY_CHAPTERS: StoryChapter[] = [
  {
    id: "ch1-eveil-feuille",
    title: "Chapitre I — L'Éveil de la Feuille",
    summary:
      "Au seuil du village, le vieux Gorō vous apprend à écouter la forêt avant d'écouter les hommes.",
    unlockLevel: 1,
    completionFragments: 15,
    quests: [
      {
        id: "s1-murmures-foret",
        title: "Les murmures de la forêt",
        narrative:
          "Gorō vous confie au seuil du village : « La forêt parle à ceux qui s'arrêtent. Accumulez de l'expérience avant de vouloir des réponses. »",
        objective: { kind: "exp_cumule", amount: 400, label: "Gagner 400 exp" },
        rewards: { exp: 150, ryo: 150, fragments: 10 },
      },
      {
        id: "s2-pacte-chene",
        title: "Le pacte du vieux chêne",
        narrative:
          "Un chêne millénaire marque la limite du territoire ; les corbeaux y scellent les pactes de sang calme.",
        objective: { kind: "victoires", amount: 5, label: "Remporter 5 missions" },
        rewards: { exp: 200, ryo: 200, fragments: 10 },
      },
      {
        id: "s3-premiere-veille",
        title: "La première veille",
        narrative:
          "La première garde de nuit se fait seul, entre les lanternes et les brutes : le parchemin jugera votre sang-froid.",
        objective: { kind: "mini_jeux", amount: 3, label: "Réussir 3 mini-jeux" },
        rewards: { exp: 300, ryo: 250, fragments: 15 },
      },
    ],
  },
  {
    id: "ch2-caravane-brumes",
    title: "Chapitre II — La Caravane des Brumes",
    summary:
      "Une caravane arrive sans escorte et un colporteur au chapeau de paille connaît chaque nom du village, sauf le sien.",
    unlockLevel: 8,
    completionFragments: 30,
    quests: [
      {
        id: "s4-ombre-route",
        title: "L'ombre sur la route",
        narrative:
          "Les traces de la caravane s'arrêtent au pont ; ce qui l'a escortée jusqu'ici ne laisse pas de trace de pas.",
        objective: { kind: "victoires", amount: 12, label: "Remporter 12 missions" },
        rewards: { exp: 500, ryo: 400, fragments: 15 },
      },
      {
        id: "s5-colporteur",
        title: "Le colporteur sans visage",
        narrative:
          "Le marchand ouvre son sac : des noms, des promesses, des ninjas. Il faut bien invoquer pour vérifier ses marchandises.",
        objective: { kind: "invocations", amount: 8, label: "Effectuer 8 invocations" },
        rewards: { exp: 650, ryo: 500, fragments: 20 },
      },
      {
        id: "s6-lanternes-yae",
        title: "Les lanternes de Yae",
        narrative:
          "Yae allume des lanternes pour ceux qui ne reviennent pas ; elle vous demande d'en mériter une.",
        objective: { kind: "exp_cumule", amount: 3000, label: "Gagner 3 000 exp" },
        rewards: { exp: 800, ryo: 600, fragments: 20 },
      },
    ],
  },
  {
    id: "ch3-silence-forge",
    title: "Chapitre III — Le Silence de la Forge",
    summary:
      "Ayame affirme que chaque lame garde la mémoire de ses victoires ; la forge a une dette et le fer un jugement.",
    unlockLevel: 16,
    completionFragments: 50,
    quests: [
      {
        id: "s7-fer-souvenir",
        title: "Le fer qui se souvient",
        narrative:
          "« Une lame honnête raconte ses combats », dit la forgeronne en tendant la vôtre vers la lumière.",
        objective: { kind: "victoires", amount: 25, label: "Remporter 25 missions" },
        rewards: { exp: 1200, ryo: 800, fragments: 25 },
      },
      {
        id: "s8-dette-forge",
        title: "La dette de la forge",
        narrative:
          "Le charbon manque, les commandes s'accumulent : la forge a besoin de mains fidèles et de métal neuf.",
        objective: { kind: "invocations", amount: 15, label: "Effectuer 15 invocations" },
        rewards: { exp: 1400, ryo: 900, fragments: 25 },
      },
      {
        id: "s9-jugement-fer",
        title: "Le jugement du fer",
        narrative:
          "Une lame n'est digne que si sa pointe a connu la pierre du parchemin : Ayame exige l'épreuve.",
        objective: { kind: "mini_jeux", amount: 12, label: "Réussir 12 mini-jeux" },
        rewards: { exp: 1700, ryo: 1100, fragments: 30 },
      },
    ],
  },
  {
    id: "ch4-cendres-sanctuaire",
    title: "Chapitre IV — Les Cendres du Sanctuaire",
    summary:
      "Le sanctuaire a brûlé il y a un an et les cendres restent chaudes ; un sceau de garde y a été fendu en deux.",
    unlockLevel: 24,
    completionFragments: 80,
    quests: [
      {
        id: "s10-veille-cendres",
        title: "La veille des cendres",
        narrative:
          "On veille les cendres comme on veille les malades : en accumulant des forces pour la nuit suivante.",
        objective: { kind: "exp_cumule", amount: 20000, label: "Gagner 20 000 exp" },
        rewards: { exp: 2200, ryo: 1400, fragments: 30 },
      },
      {
        id: "s11-sceau-brise",
        title: "Le sceau brisé",
        narrative:
          "Le sceau de garde gisait dans les cendres, fendu en deux : ce qui l'a brisé connaît vos victoires.",
        objective: { kind: "victoires", amount: 45, label: "Remporter 45 missions" },
        rewards: { exp: 2600, ryo: 1600, fragments: 35 },
      },
      {
        id: "s12-garde-nuit",
        title: "La garde de la nuit",
        narrative:
          "Les veilleurs du sanctuaire ne dorment plus ; prenez leur relève jusqu'à ce que la pierre cède.",
        objective: { kind: "mini_jeux", amount: 20, label: "Réussir 20 mini-jeux" },
        rewards: { exp: 3000, ryo: 1800, fragments: 40 },
      },
    ],
  },
  {
    id: "ch5-aube-dernier-sceau",
    title: "Chapitre V — L'Aube du Dernier Sceau",
    summary:
      "Les anciens convoquent celui qui a tenu toutes les gardes : la nuit la plus longue précède le sceau de l'aube.",
    unlockLevel: 32,
    completionFragments: 120,
    quests: [
      {
        id: "s13-concile-ombres",
        title: "Le concile des ombres",
        narrative:
          "Les anciens du village siègent à la lueur des bougies et exigent de voir vos alliés d'invocation.",
        objective: { kind: "invocations", amount: 30, label: "Effectuer 30 invocations" },
        rewards: { exp: 3800, ryo: 2200, fragments: 40 },
      },
      {
        id: "s14-derniere-veille",
        title: "La dernière veille",
        narrative:
          "La nuit la plus longue de l'année commence ; personne ne doit passer le pont avant l'aube.",
        objective: { kind: "victoires", amount: 70, label: "Remporter 70 missions" },
        rewards: { exp: 4400, ryo: 2600, fragments: 50 },
      },
      {
        id: "s15-sceau-aube",
        title: "Le sceau de l'aube",
        narrative:
          "À l'aube, le village gravera votre nom dans le dernier sceau ; gagnez-en la hauteur.",
        objective: { kind: "exp_cumule", amount: 60000, label: "Gagner 60 000 exp" },
        rewards: { exp: 5200, ryo: 3000, fragments: 60 },
      },
    ],
  },
];

/** Quêtes de scénario à plat, dans l'ordre strict de la chronique. */
export const STORY_QUESTS: StoryQuest[] = STORY_CHAPTERS.flatMap((c) => c.quests);

export function findStoryQuest(id: string): StoryQuest {
  const q = STORY_QUESTS.find((x) => x.id === id);
  if (!q) throw new Error("Quête de scénario inconnue : " + id);
  return q;
}

/** Chapitre propriétaire d'une quête de scénario. */
export function findStoryChapter(questId: string): StoryChapter {
  const c = STORY_CHAPTERS.find((ch) => ch.quests.some((q) => q.id === questId));
  if (!c) throw new Error("Quête de scénario inconnue : " + questId);
  return c;
}

export interface StoryState {
  /** Quêtes de scénario revendiquées. */
  claimed: string[];
  /** Quête active : identifiant -> valeur du compteur au démarrage. */
  active: Record<string, number>;
  /** Boss de fin de chapitre vaincus (identifiants des boss). */
  bossesDefeated: string[];
}

export function createStoryState(): StoryState {
  return { claimed: [], active: {}, bossesDefeated: [] };
}

/** Un chapitre est terminé lorsque toutes ses quêtes sont revendiquées. */
export function isStoryChapterComplete(chapter: StoryChapter, state: StoryState): boolean {
  return chapter.quests.every((q) => state.claimed.includes(q.id));
}

export type StoryAvailability =
  | { status: "locked"; reason: "niveau" | "sequence" }
  | { status: "available" }
  | { status: "active" }
  | { status: "completed" };

/**
 * Disponibilité d'une quête de scénario : la chronique est strictement
 * séquentielle, et chaque chapitre exige son niveau de déblocage.
 */
export function storyQuestAvailability(
  quest: StoryQuest,
  state: StoryState,
  level: number
): StoryAvailability {
  if (state.claimed.includes(quest.id)) return { status: "completed" };
  if (state.active[quest.id] !== undefined) return { status: "active" };
  const index = STORY_QUESTS.findIndex((q) => q.id === quest.id);
  if (index > 0 && !state.claimed.includes(STORY_QUESTS[index - 1].id)) {
    return { status: "locked", reason: "sequence" };
  }
  const chapter = findStoryChapter(quest.id);
  if (level < chapter.unlockLevel) return { status: "locked", reason: "niveau" };
  return { status: "available" };
}

/** Démarre une quête : mémorise la base du compteur pour mesurer le progrès. */
export function startStoryQuest(
  questId: string,
  state: StoryState,
  counters: Record<StoryCounterKind, number>
): StoryState {
  const quest = findStoryQuest(questId);
  if (state.claimed.includes(quest.id) || state.active[quest.id] !== undefined) {
    return state;
  }
  return { ...state, active: { ...state.active, [quest.id]: counters[quest.objective.kind] } };
}

/** Progrès de la quête active : distance parcourue depuis la base. */
export function storyQuestProgress(
  quest: StoryQuest,
  state: StoryState,
  counters: Record<StoryCounterKind, number>
): number {
  const base = state.active[quest.id];
  if (base === undefined) return 0;
  return Math.max(0, Math.min(quest.objective.amount, counters[quest.objective.kind] - base));
}

export function isStoryQuestComplete(
  quest: StoryQuest,
  state: StoryState,
  counters: Record<StoryCounterKind, number>
): boolean {
  return storyQuestProgress(quest, state, counters) >= quest.objective.amount;
}

export interface StoryClaimResult {
  story: StoryState;
  exp: number;
  ryo: number;
  fragments: number;
  /** Vrai lorsque cette quête achève son chapitre. */
  chapterDone: boolean;
  /** Bonus de fragments de fin de chapitre (0 sinon). */
  chapterBonusFragments: number;
}

/** Revendique une quête de scénario terminée et verse ses récompenses. */
export function claimStoryQuest(
  quest: StoryQuest,
  state: StoryState,
  counters: Record<StoryCounterKind, number>
): StoryClaimResult {
  if (state.claimed.includes(quest.id)) {
    throw new Error("Quête de scénario déjà revendiquée.");
  }
  if (!isStoryQuestComplete(quest, state, counters)) {
    throw new Error("Objectif de scénario non atteint.");
  }
  const active = { ...state.active };
  delete active[quest.id];
  const claimed = [...state.claimed, quest.id];
  const chapter = findStoryChapter(quest.id);
  const chapterDone = chapter.quests.every((q) => claimed.includes(q.id));
  return {
    story: { claimed, active },
    exp: quest.rewards.exp,
    ryo: quest.rewards.ryo,
    fragments: quest.rewards.fragments,
    chapterDone,
    chapterBonusFragments: chapterDone ? chapter.completionFragments : 0,
  };
}

/** Avancement d'un chapitre : quêtes revendiquées sur total. */
export function storyChapterProgress(chapter: StoryChapter, state: StoryState): { done: number; total: number } {
  return { done: chapter.quests.filter((q) => state.claimed.includes(q.id)).length, total: chapter.quests.length };
}

/** Normalise un état de scénario lu d'une sauvegarde (formats anciens). */
export function normalizeStoryState(raw: unknown): StoryState {
  const r = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const claimed: string[] = Array.isArray(r.claimed)
    ? r.claimed.filter((id): id is string => typeof id === "string" && STORY_QUESTS.some((q) => q.id === id))
    : [];
  const active: Record<string, number> = {};
  if (typeof r.active === "object" && r.active !== null) {
    for (const [id, base] of Object.entries(r.active as Record<string, unknown>)) {
      if (!STORY_QUESTS.some((q) => q.id === id)) continue;
      if (claimed.includes(id)) continue;
      if (typeof base === "number" && Number.isFinite(base) && base >= 0) {
        active[id] = Math.floor(base);
      }
    }
  }
  const bossesDefeated: string[] = Array.isArray(r.bossesDefeated)
    ? [...new Set(r.bossesDefeated.filter((id): id is string => typeof id === "string"))]
    : [];
  return { claimed: [...new Set(claimed)], active, bossesDefeated };
}
