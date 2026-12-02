/**
 * Vérification des quêtes de scénario à chapitres : séquence stricte,
 * objectifs mesurés depuis le démarrage, bonus de fin de chapitre,
 * intégration à la sauvegarde ; boss de fin de chapitre (disponibilité,
 * adaptation mission, persistance) et titres narratifs de chronique.
 * Exécutable sans dépendance via
 * `node --experimental-strip-types --test scripts/verify-story.test.ts`.
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  STORY_CHAPTERS,
  STORY_QUESTS,
  claimStoryQuest,
  createStoryState,
  findStoryChapter,
  findStoryQuest,
  isStoryQuestComplete,
  normalizeStoryState,
  startStoryQuest,
  storyChapterProgress,
  storyQuestAvailability,
  storyQuestProgress,
} from "../src/lib/story-chapters.ts";
import { createDefaultSave, deserialize, serialize } from "../src/lib/game-save.ts";
import {
  STORY_BOSSES,
  bossAvailability,
  bossMission,
  chapterOfBoss,
  findMissionOrBoss,
  findStoryBoss,
} from "../src/lib/story-bosses.ts";
import { isStoryChapterComplete } from "../src/lib/story-chapters.ts";
import { TITLES, titleUnlocked, type TitleContext } from "../src/lib/rpg.ts";
import type { Chronicle, ChronicleEntry } from "../src/lib/chronicle.ts";

function counters(overrides: Partial<Record<string, number>> = {}) {
  return {
    exp_cumule: 0,
    victoires: 0,
    invocations: 0,
    mini_jeux: 0,
    ...overrides,
  };
}

test("la chronique compte cinq chapitres de trois quêtes, aux niveaux croissants", () => {
  assert.equal(STORY_CHAPTERS.length, 5);
  assert.equal(STORY_QUESTS.length, 15);
  for (const chapter of STORY_CHAPTERS) {
    assert.equal(chapter.quests.length, 3);
    assert.ok(chapter.unlockLevel >= 1);
    assert.ok(chapter.completionFragments > 0);
    for (const q of chapter.quests) {
      assert.ok(q.objective.amount > 0);
      assert.ok(q.rewards.exp > 0 && q.rewards.ryo > 0 && q.rewards.fragments > 0);
      assert.equal(findStoryChapter(q.id).id, chapter.id);
    }
  }
  const levels = STORY_CHAPTERS.map((c) => c.unlockLevel);
  for (let i = 1; i < levels.length; i++) {
    assert.ok(levels[i] > levels[i - 1], "les chapitres se déverrouillent dans l'ordre des niveaux");
  }
});

test("la chronique est strictement séquentielle et verrouillée par niveau", () => {
  const state = createStoryState();
  const first = STORY_QUESTS[0];
  const second = STORY_QUESTS[1];
  // Première quête disponible dès le niveau 1.
  assert.equal(storyQuestAvailability(first, state, 1).status, "available");
  // La deuxième reste scellée tant que la première n'est pas revendiquée.
  assert.deepEqual(storyQuestAvailability(second, state, 40), { status: "locked", reason: "sequence" });
  // Un chapitre ultérieur exige son niveau même si la séquence est respectée.
  const lastChapter = STORY_CHAPTERS[STORY_CHAPTERS.length - 1];
  const claimedBefore = lastChapter.quests[0].id;
  const fakeState = {
    claimed: STORY_QUESTS.filter((q) => q.id !== claimedBefore).map((q) => q.id),
    active: {},
  };
  assert.deepEqual(storyQuestAvailability(lastChapter.quests[0], fakeState, 1), {
    status: "locked",
    reason: "niveau",
  });
});

test("les objectifs se mesurent depuis le démarrage de la quête", () => {
  const quest = findStoryQuest("s2-pacte-chene"); // 5 victoires
  let state = createStoryState();
  // Trois victoires avant le démarrage : elles ne comptent pas.
  let c = counters({ victoires: 3 });
  state = startStoryQuest(quest.id, state, c);
  assert.equal(storyQuestAvailability(quest, state, 1).status, "active");
  assert.equal(storyQuestProgress(quest, state, c), 0);
  // Deux victoires de plus : progrès mesuré, pas encore complet.
  c = counters({ victoires: 5 });
  assert.equal(storyQuestProgress(quest, state, c), 2);
  assert.equal(isStoryQuestComplete(quest, state, c), false);
  // Trois de plus : objectif atteint.
  c = counters({ victoires: 8 });
  assert.equal(storyQuestProgress(quest, state, c), 5);
  assert.equal(isStoryQuestComplete(quest, state, c), true);
  // Redémarrer une quête active ou revendiquée ne change rien.
  const restarted = startStoryQuest(quest.id, state, counters({ victoires: 100 }));
  assert.equal(restarted.active[quest.id], state.active[quest.id]);
});

test("la réclamation verse les récompenses et le bonus de fin de chapitre", () => {
  const quest = findStoryQuest("s3-premiere-veille"); // dernière du chapitre I
  const state = {
    claimed: ["s1-murmures-foret", "s2-pacte-chene"],
    active: { "s3-premiere-veille": 0 },
  };
  const c = counters({ mini_jeux: 3 });
  assert.equal(isStoryQuestComplete(quest, state, c), true);
  const result = claimStoryQuest(quest, state, c);
  assert.equal(result.chapterDone, true);
  assert.equal(result.chapterBonusFragments, STORY_CHAPTERS[0].completionFragments);
  assert.ok(result.story.claimed.includes(quest.id));
  assert.equal(result.story.active[quest.id], undefined);
  // Une quête intermédiaire ne déclenche pas le bonus de chapitre.
  const mid = findStoryQuest("s1-murmures-foret");
  const midResult = claimStoryQuest(mid, { claimed: [], active: { "s1-murmures-foret": 0 } }, counters({ exp_cumule: 400 }));
  assert.equal(midResult.chapterDone, false);
  assert.equal(midResult.chapterBonusFragments, 0);
  // Réclamer deux fois ou incomplet : refus.
  assert.throws(() => claimStoryQuest(quest, result.story, c), /déjà revendiquée/);
  assert.throws(
    () => claimStoryQuest(findStoryQuest("s4-ombre-route"), { claimed: [], active: { "s4-ombre-route": 0 } }, counters({ victoires: 0 })),
    /non atteint/
  );
});

test("storyChapterProgress compte les quêtes revendiquées d'un chapitre", () => {
  const chapter = STORY_CHAPTERS[0];
  const state = { claimed: [chapter.quests[0].id], active: {} };
  const prog = storyChapterProgress(chapter, state);
  assert.deepEqual(prog, { done: 1, total: 3 });
});

test("normalizeStoryState tolère les formats anciens et les valeurs aberrantes", () => {
  // Absent : état vierge.
  assert.deepEqual(normalizeStoryState(undefined), { claimed: [], active: {}, bossesDefeated: [] });
  assert.deepEqual(normalizeStoryState(null), { claimed: [], active: {}, bossesDefeated: [] });
  // Identifiants inconnus filtrés, doublons retirés, actifs réclamés écartés.
  const cleaned = normalizeStoryState({
    claimed: ["s1-murmures-foret", "s1-murmures-foret", "quête-inconnue"],
    active: { "s2-pacte-chene": 3.7, "s1-murmures-foret": 10, "inconnu": 1 },
  });
  assert.deepEqual(cleaned.claimed, ["s1-murmures-foret"]);
  assert.deepEqual(cleaned.active, { "s2-pacte-chene": 3 });
  // Valeurs aberrantes ignorées.
  const junk = normalizeStoryState({ claimed: "non", active: [1, 2] });
  assert.deepEqual(junk, { claimed: [], active: {}, bossesDefeated: [] });
});

test("persistance : le scénario fait l'aller-retour sauvegarde et migre sans perte", () => {
  const W0 = Date.now();
  const save = createDefaultSave(W0);
  assert.deepEqual(save.story, { claimed: [], active: {}, bossesDefeated: [] });
  const quest = STORY_QUESTS[0];
  const withStory = {
    ...save,
    story: startStoryQuest(quest.id, save.story, counters({ exp_cumule: 120 })),
  };
  const back = deserialize(serialize(withStory), W0);
  assert.deepEqual(back.story, withStory.story);
  // Sauvegarde antérieure au scénario : état vierge, sans perte.
  const parsed = JSON.parse(serialize(withStory)) as Record<string, unknown>;
  delete parsed.story;
  const migrated = deserialize(JSON.stringify(parsed), W0);
  assert.deepEqual(migrated.story, { claimed: [], active: {}, bossesDefeated: [] });
  // Valeurs aberrantes ignorées au chargement.
  const junk = deserialize(
    JSON.stringify({ ...parsed, story: { claimed: ["junk"], active: { "s1-murmures-foret": -3 } } }),
    W0
  );
  assert.deepEqual(junk.story, { claimed: [], active: {}, bossesDefeated: [] });
});


// ---------------------------------------------------------------------------
// Boss de fin de chapitre
// ---------------------------------------------------------------------------

test("boss : cinq gardiens, un par chapitre, aux niveaux croissants", () => {
  assert.equal(STORY_BOSSES.length, 5);
  const ids = new Set(STORY_BOSSES.map((b) => b.id));
  assert.equal(ids.size, 5);
  for (const boss of STORY_BOSSES) {
    const chapter = chapterOfBoss(boss);
    assert.equal(chapter.id, boss.chapterId);
    assert.ok(boss.unlockLevel >= chapter.unlockLevel);
    assert.ok(boss.enemy.atk > 0 && boss.enemy.hp > 0);
    assert.ok(boss.rewards.exp > 0 && boss.rewards.ryo > 0 && boss.rewards.fragments > 0);
    assert.ok(["D", "C", "B", "A", "S"].includes(boss.rank));
  }
  // niveaux strictement croissants dans l'ordre des chapitres
  for (let i = 1; i < STORY_BOSSES.length; i++) {
    assert.ok(STORY_BOSSES[i].unlockLevel > STORY_BOSSES[i - 1].unlockLevel);
  }
});

test("boss : disponibilité verrouillée jusqu'au chapitre terminé", () => {
  const boss = findStoryBoss("boss-ch1-kodama")!;
  const chapter = chapterOfBoss(boss);
  const state = createStoryState();
  // chapitre vierge : verrouillé
  assert.equal(bossAvailability(boss, state, 40).status, "locked-chapter");
  // chapitre partiellement terminé : toujours verrouillé
  const partial = { ...state, claimed: [chapter.quests[0].id, chapter.quests[1].id] };
  assert.equal(bossAvailability(boss, partial, 40).status, "locked-chapter");
  // chapitre terminé mais niveau insuffisant
  const done = { ...state, claimed: chapter.quests.map((q) => q.id) };
  assert.equal(bossAvailability(boss, done, boss.unlockLevel - 1).status, "locked-level");
  // chapitre terminé et niveau atteint : disponible
  assert.equal(bossAvailability(boss, done, boss.unlockLevel).status, "available");
  // boss vaincu : terrassé pour toujours
  const defeated = { ...done, bossesDefeated: [boss.id] };
  assert.equal(bossAvailability(boss, defeated, 40).status, "defeated");
});

test("boss : adaptation au format mission et recherche unifiée", () => {
  const boss = findStoryBoss("boss-ch3-hanzo")!;
  const mission = bossMission(boss);
  assert.equal(mission.id, boss.id);
  assert.equal(mission.name, boss.name);
  assert.equal(mission.rank, boss.rank);
  assert.equal(mission.unlockLevel, boss.unlockLevel);
  assert.deepEqual(mission.enemy, boss.enemy);
  assert.deepEqual(mission.rewards, boss.rewards);
  // la recherche unifiée trouve missions et boss
  assert.equal(findMissionOrBoss("m1-patrouille").name, "Patrouille aux portes");
  assert.equal(findMissionOrBoss(boss.id).name, boss.name);
  // identifiant inconnu rejeté
  assert.throws(() => findMissionOrBoss("inconnu"));
  // isStoryChapterComplete cohérent avec la complétion
  const chapter = chapterOfBoss(boss);
  assert.ok(!isStoryChapterComplete(chapter, createStoryState()));
  assert.ok(isStoryChapterComplete(chapter, { ...createStoryState(), claimed: chapter.quests.map((q) => q.id) }));
});

test("boss : persistance des boss vaincus dans la sauvegarde", () => {
  const W0 = Date.now();
  const save = createDefaultSave(W0);
  assert.deepEqual(save.story.bossesDefeated, []);
  const withBoss = { ...save, story: { ...save.story, bossesDefeated: ["boss-ch1-kodama"] } };
  const back = deserialize(serialize(withBoss), W0);
  assert.deepEqual(back.story.bossesDefeated, ["boss-ch1-kodama"]);
  // sauvegarde antérieure : liste vide, sans perte
  const parsed = JSON.parse(serialize(withBoss)) as Record<string, unknown>;
  delete (parsed.story as Record<string, unknown>).bossesDefeated;
  const migrated = deserialize(JSON.stringify(parsed), W0);
  assert.deepEqual(migrated.story.bossesDefeated, []);
  // valeurs aberrantes ignorées et doublons supprimés
  const junk = deserialize(
    JSON.stringify({
      ...parsed,
      story: { ...parsed.story, bossesDefeated: ["boss-ch1-kodama", "boss-ch1-kodama", 42, null] },
    }),
    W0
  );
  assert.deepEqual(junk.story.bossesDefeated, ["boss-ch1-kodama"]);
});

// ---------------------------------------------------------------------------
// Titres narratifs de chronique
// ---------------------------------------------------------------------------

function titleCtx(chronicle: Chronicle): TitleContext {
  return { achievements: [], codexClaimed: [], inGuild: false, chronicle };
}

function entry(kind: ChronicleEntry["kind"], n = 1): ChronicleEntry[] {
  return Array.from({ length: n }, (_, i) => ({ at: 1000 + i, kind, text: "Exploit " + i }));
}

test("titres de chronique : six titres narratifs au catalogue", () => {
  const chronicleTitles = TITLES.filter((t) => t.requires?.chronicle);
  assert.equal(chronicleTitles.length, 6);
  assert.equal(TITLES.length, 16);
  const ids = chronicleTitles.map((t) => t.id);
  assert.deepEqual(ids, [
    "premiere-encre",
    "lame-du-village",
    "eveil-du-sage",
    "enfant-de-la-lune",
    "chroniqueur",
    "legende-vivante",
  ]);
});

test("titres de chronique : déverrouillage selon les entrées", () => {
  const byId = (id: string) => TITLES.find((t) => t.id === id)!;
  // chronique vierge : aucun titre narratif débloqué
  for (const t of TITLES.filter((x) => x.requires?.chronicle)) {
    assert.ok(!titleUnlocked(t, 40, titleCtx([])));
  }
  // 1 entrée : Première Encre
  assert.ok(titleUnlocked(byId("premiere-encre"), 1, titleCtx(entry("victoire"))));
  // 5 victoires : Lame du Village (4 ne suffisent pas)
  assert.ok(!titleUnlocked(byId("lame-du-village"), 1, titleCtx(entry("victoire", 4))));
  assert.ok(titleUnlocked(byId("lame-du-village"), 1, titleCtx(entry("victoire", 5))));
  // 1 éveil : Éveil du Sage
  assert.ok(titleUnlocked(byId("eveil-du-sage"), 1, titleCtx(entry("eveil"))));
  // 1 convergence : Enfant de la Lune
  assert.ok(titleUnlocked(byId("enfant-de-la-lune"), 1, titleCtx(entry("convergence"))));
  // 15 entrées : Chroniqueur du Village (14 ne suffisent pas)
  assert.ok(!titleUnlocked(byId("chroniqueur"), 1, titleCtx(entry("evenement", 14))));
  assert.ok(titleUnlocked(byId("chroniqueur"), 1, titleCtx(entry("evenement", 15))));
  // les 4 types présents : Légende Vivante
  const four: Chronicle = [
    ...entry("victoire"),
    ...entry("eveil"),
    ...entry("evenement"),
    ...entry("convergence"),
  ];
  assert.ok(!titleUnlocked(byId("legende-vivante"), 1, titleCtx(entry("victoire", 4))));
  assert.ok(titleUnlocked(byId("legende-vivante"), 1, titleCtx(four)));
  // les titres classiques ne dépendent pas de la chronique
  assert.ok(titleUnlocked(byId("aspirant"), 1, titleCtx([])));
  assert.ok(!titleUnlocked(byId("foudre-kage"), 39, titleCtx(four)));
});
