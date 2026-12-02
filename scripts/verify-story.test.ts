/**
 * Vérification des quêtes de scénario à chapitres : séquence stricte,
 * objectifs mesurés depuis le démarrage, bonus de fin de chapitre,
 * intégration à la sauvegarde. Exécutable sans dépendance via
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
  assert.deepEqual(normalizeStoryState(undefined), { claimed: [], active: {} });
  assert.deepEqual(normalizeStoryState(null), { claimed: [], active: {} });
  // Identifiants inconnus filtrés, doublons retirés, actifs réclamés écartés.
  const cleaned = normalizeStoryState({
    claimed: ["s1-murmures-foret", "s1-murmures-foret", "quête-inconnue"],
    active: { "s2-pacte-chene": 3.7, "s1-murmures-foret": 10, "inconnu": 1 },
  });
  assert.deepEqual(cleaned.claimed, ["s1-murmures-foret"]);
  assert.deepEqual(cleaned.active, { "s2-pacte-chene": 3 });
  // Valeurs aberrantes ignorées.
  const junk = normalizeStoryState({ claimed: "non", active: [1, 2] });
  assert.deepEqual(junk, { claimed: [], active: {} });
});

test("persistance : le scénario fait l'aller-retour sauvegarde et migre sans perte", () => {
  const W0 = Date.now();
  const save = createDefaultSave(W0);
  assert.deepEqual(save.story, { claimed: [], active: {} });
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
  assert.deepEqual(migrated.story, { claimed: [], active: {} });
  // Valeurs aberrantes ignorées au chargement.
  const junk = deserialize(
    JSON.stringify({ ...parsed, story: { claimed: ["junk"], active: { "s1-murmures-foret": -3 } } }),
    W0
  );
  assert.deepEqual(junk.story, { claimed: [], active: {} });
});
