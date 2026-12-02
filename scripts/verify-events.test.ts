/**
 * Vérification des événements hebdomadaires enrichis : rotation des 8
 * événements, cohérence des objectifs, cycle snapshot/réclamation et
 * persistance dans la sauvegarde. Exécutable sans dépendance via
 * `node --experimental-strip-types --test scripts/verify-events.test.ts`.
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  activeEventFor,
  claimEventQuest,
  createEventQuestState,
  eventFor,
  eventObjectiveRewards,
  eventQuestProgress,
  eventRewardBonusPct,
  EVENT_POOL,
  msUntilActiveEventEnd,
  msUntilEventEnd,
  normalizeEventQuest,
  rollEventQuest,
  specialEventActive,
} from "../src/lib/events.ts";
import { weekKeyOf } from "../src/lib/guild-quest.ts";
import { createDefaultSave, deserialize, serialize } from "../src/lib/game-save.ts";

const DAY = 86_400_000;
/** Lundi 5 janvier 2026, 12:00 locale (référence déterministe). */
const W0 = new Date(2026, 0, 5, 12, 0, 0).getTime();

test("rotation : 8 semaines consécutives couvrent les 8 événements, objectifs cohérents", () => {
  assert.equal(EVENT_POOL.length, 8);
  const ids = new Set<string>();
  for (let i = 0; i < 8; i++) {
    const t = W0 + i * 7 * DAY;
    const ev = eventFor(t);
    assert.equal(ev.id, eventFor(t).id, "sélection déterministe");
    assert.ok(ev.objective.amount > 0, "objectif strictement positif");
    assert.ok(ev.objective.rewards.exp > 0 && ev.objective.rewards.ryo > 0 && ev.objective.rewards.fragments > 0);
    ids.add(ev.id);
  }
  assert.equal(ids.size, 8);
  // ids uniques dans le pool
  assert.equal(new Set(EVENT_POOL.map((e) => e.id)).size, 8);
});

test("rollEventQuest : bascule de semaine = nouveau snapshot, reset de claimed", () => {
  const s0 = createEventQuestState(W0);
  assert.equal(s0.weekKey, weekKeyOf(W0));
  assert.equal(s0.baseVictories, 0);
  assert.equal(s0.claimed, false);

  // même semaine : état inchangé, même après victoires
  const claimed = { ...s0, claimed: true, baseVictories: 5 };
  assert.equal(rollEventQuest(claimed, 12, W0 + 3 * DAY), claimed);

  // semaine suivante : nouveau snapshot, claimed remis à false
  const next = rollEventQuest(claimed, 12, W0 + 7 * DAY);
  assert.equal(next.weekKey, weekKeyOf(W0 + 7 * DAY));
  assert.equal(next.baseVictories, 12);
  assert.equal(next.claimed, false);
});

test("eventQuestProgress : delta depuis le snapshot, borné à l'objectif", () => {
  const now = W0;
  const ev = eventFor(now);
  const st = createEventQuestState(now);
  // pas de victoire cette semaine
  assert.equal(eventQuestProgress(ev, st, 0), 0);
  // 3 victoires depuis le début de semaine
  assert.equal(eventQuestProgress(ev, st, 3), 3);
  // borné au montant requis, même avec un compteur global énorme
  assert.equal(eventQuestProgress(ev, st, ev.objective.amount + 100), ev.objective.amount);
  // snapshot non nul : seul le delta compte
  const mid = { weekKey: st.weekKey, baseVictories: 40, claimed: false };
  assert.equal(eventQuestProgress(ev, mid, 43), 3);
  // compteur global inférieur au snapshot (données aberrantes) : 0
  assert.equal(eventQuestProgress(ev, mid, 10), 0);
});

test("claimEventQuest : refuse incomplet, déjà réclamé, hors rotation ; succès sinon", () => {
  const now = W0;
  const ev = eventFor(now);
  const st = createEventQuestState(now);

  // objectif incomplet
  assert.throws(() => claimEventQuest(ev, st, ev.objective.amount - 1, now), /incomplet/);

  // déjà réclamé
  const done = claimEventQuest(ev, st, ev.objective.amount, now);
  assert.equal(done.claimed, true);
  assert.equal(done.baseVictories, st.baseVictories);
  assert.throws(() => claimEventQuest(ev, done, ev.objective.amount + 10, now), /déjà réclamé/);

  // hors rotation : événement d'une autre semaine
  const other = eventFor(W0 + 7 * DAY);
  assert.throws(() => claimEventQuest(other, st, other.objective.amount, now), /hors rotation/);

  // état périmé (semaine précédente) : à replanifier
  const stale = { weekKey: weekKeyOf(W0 - 7 * DAY), baseVictories: 0, claimed: false };
  assert.throws(() => claimEventQuest(ev, stale, 100, now), /replanifier/);

  // succès au montant exact
  const exact = claimEventQuest(ev, st, ev.objective.amount, now);
  assert.equal(exact.claimed, true);
});

test("normalizeEventQuest : formats anciens et valeurs aberrantes", () => {
  const now = W0;
  // objet complet : conservé
  const full = { weekKey: weekKeyOf(now), baseVictories: 7, claimed: true };
  assert.deepEqual(normalizeEventQuest(full, now), full);
  // null / undefined : état vierge de la semaine courante
  assert.deepEqual(normalizeEventQuest(null, now), createEventQuestState(now));
  assert.deepEqual(normalizeEventQuest(undefined, now), createEventQuestState(now));
  // champs manquants ou aberrants : valeurs par défaut sûres
  assert.deepEqual(normalizeEventQuest({}, now), createEventQuestState(now));
  const weird = normalizeEventQuest({ weekKey: 42, baseVictories: -3.7, claimed: "oui" }, now);
  assert.equal(weird.weekKey, weekKeyOf(now));
  assert.equal(weird.baseVictories, 0);
  assert.equal(weird.claimed, false);
  const frac = normalizeEventQuest({ weekKey: weekKeyOf(now), baseVictories: 2.9, claimed: false }, now);
  assert.equal(frac.baseVictories, 2);
});

test("persistance : eventQuest vierge par défaut, aller-retour serialize/deserialize", () => {
  const now = W0;
  const save = createDefaultSave(now);
  assert.deepEqual(save.eventQuest, createEventQuestState(now));

  // aller-retour intégral avec objectif réclamé
  const claimed = { ...save.eventQuest, claimed: true, baseVictories: 4 };
  const withQuest = { ...save, eventQuest: claimed };
  const back = deserialize(serialize(withQuest), now);
  assert.deepEqual(back.eventQuest, claimed);

  // sauvegarde sans champ eventQuest (ancien format) : normalisée sans perte
  const legacy = serialize(withQuest);
  const parsed = JSON.parse(legacy) as Record<string, unknown>;
  delete parsed.eventQuest;
  const migrated = deserialize(JSON.stringify(parsed), now);
  assert.deepEqual(migrated.eventQuest, createEventQuestState(now));

  // bascule de semaine à la désérialisation : nouveau snapshot des victoires
  const nextWeek = deserialize(legacy, now + 7 * DAY);
  assert.equal(nextWeek.eventQuest.weekKey, weekKeyOf(now + 7 * DAY));
  assert.equal(nextWeek.eventQuest.baseVictories, save.quests.counters.victoires);
  assert.equal(nextWeek.eventQuest.claimed, false);
});

test("récompenses évolutives : bonus par rang, arrondi entier", () => {
  // paliers de rang : Aspirant 1, Genin 5, Chūnin 12, Jōnin 20, Anbu 28, Kage 40
  assert.equal(eventRewardBonusPct(1), 0);
  assert.equal(eventRewardBonusPct(4), 0);
  assert.equal(eventRewardBonusPct(5), 15);
  assert.equal(eventRewardBonusPct(12), 30);
  assert.equal(eventRewardBonusPct(20), 45);
  assert.equal(eventRewardBonusPct(28), 60);
  assert.equal(eventRewardBonusPct(40), 75);

  const obj = { amount: 10, rewards: { exp: 800, ryo: 800, fragments: 30 } };
  // Aspirant : récompenses de base intactes
  assert.deepEqual(eventObjectiveRewards(obj, 1), obj.rewards);
  // Jōnin (+45 %) : 800 -> 1160, 30 -> 44
  assert.deepEqual(eventObjectiveRewards(obj, 20), { exp: 1160, ryo: 1160, fragments: 44 });
  // Kage (+75 %) : 800 -> 1400, 30 -> 53
  assert.deepEqual(eventObjectiveRewards(obj, 40), { exp: 1400, ryo: 1400, fragments: 53 });
});

test("convergence de fin de mois : fenêtre des trois derniers jours", () => {
  // janvier 2026 : 31 jours, fenêtre = 29, 30, 31 janvier
  const jan28 = new Date(2026, 0, 28, 12, 0, 0).getTime();
  const jan29 = new Date(2026, 0, 29, 0, 0, 0).getTime();
  const jan31 = new Date(2026, 0, 31, 23, 0, 0).getTime();
  const feb1 = new Date(2026, 1, 1, 0, 0, 0).getTime();
  assert.equal(specialEventActive(jan28), false);
  assert.equal(specialEventActive(jan29), true);
  assert.equal(specialEventActive(jan31), true);
  assert.equal(specialEventActive(feb1), false);

  // hors fenêtre : l'événement actif est l'événement hebdomadaire tel quel
  assert.equal(activeEventFor(jan28), eventFor(jan28));
  assert.equal(msUntilActiveEventEnd(jan28), msUntilEventEnd(jan28));
});

test("convergence de fin de mois : fusion des bonus, objectif préservé", () => {
  const jan29 = new Date(2026, 0, 29, 12, 0, 0).getTime();
  const weekly = eventFor(jan29);
  const merged = activeEventFor(jan29);
  assert.equal(merged.id, weekly.id, "identifiant hebdomadaire préservé");
  assert.deepEqual(merged.objective, weekly.objective);
  assert.ok(merged.name.includes("Convergence"));
  assert.equal(merged.bonuses.expPct, (weekly.bonuses.expPct ?? 0) + 30);
  assert.equal(merged.bonuses.ryoPct, (weekly.bonuses.ryoPct ?? 0) + 30);
  assert.equal(merged.bonuses.fragmentsPct, (weekly.bonuses.fragmentsPct ?? 0) + 30);
  assert.equal(merged.bonuses.ssrPct, (weekly.bonuses.ssrPct ?? 0) + 2);
  // compte à rebours : fin du mois pendant la convergence
  assert.equal(msUntilActiveEventEnd(jan29), new Date(2026, 1, 1, 0, 0, 0).getTime() - jan29);

  // l'objectif hebdomadaire reste réclamable avec l'événement fusionné
  const st = createEventQuestState(jan29);
  const done = claimEventQuest(merged, st, merged.objective.amount, jan29);
  assert.equal(done.claimed, true);
});
