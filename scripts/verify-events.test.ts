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
  FIN_DE_MOIS_EVENT,
  eventObjectiveRewards,
  eventQuestProgress,
  eventRewardBonusPct,
  eventStats,
  EVENT_POOL,
  msUntilActiveEventEnd,
  msUntilEventEnd,
  msUntilSpecialEventStart,
  normalizeEventQuest,
  rollEventQuest,
  specialEventActive,
  upcomingConvergenceWindows,
  upcomingEventWindows,
} from "../src/lib/events.ts";
import { eventBackdropDataUri, eventBackdropSvg } from "../src/assets/event-art.ts";
import { playAchievementSfx, playClaimSfx, setSfxEnabled, sfxEnabled } from "../src/lib/sfx.ts";
import {
  AMBIENT_ZONES,
  ambientZone,
  primeAmbientAudio,
  resumeAmbientIfEnabled,
  setAmbientZone,
  stopAmbient,
} from "../src/lib/ambient.ts";
import {
  checkEventReminders,
  computeEventReminders,
  CONVERGENCE_APPROACH_MS,
  loadReminderSeen,
  notifEnabled,
  setNotifEnabled,
} from "../src/lib/notifications.ts";
import {
  ACHIEVEMENTS,
  createAchievementsState,
  evaluateAchievements,
} from "../src/lib/achievements.ts";
import { createQuestProgress, recordQuestEvent } from "../src/lib/rpg.ts";
import { createDefaultState } from "../src/lib/game.ts";
import { weekKeyOf } from "../src/lib/guild-quest.ts";
import {
  applyTheme,
  getThemePref,
  nextThemePref,
  resolveTheme,
  setThemePref,
} from "../src/lib/theme.ts";
import { createDefaultSave, deserialize, serialize } from "../src/lib/game-save.ts";
import {
  bourseCost,
  bourseRyo,
  coffreCost,
  exchangeFragments,
  FERVEUR_COST,
  FERVEUR_MS,
} from "../src/lib/fragment-exchange.ts";
import {
  CHRONICLE_CAP,
  createChronicle,
  normalizeChronicle,
  pushChronicle,
} from "../src/lib/chronicle.ts";
import { shopStock } from "../src/lib/market.ts";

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

test("annonce en amont : ouverture de la fenêtre de Convergence", () => {
  const jan29 = new Date(2026, 0, 29, 0, 0, 0).getTime();
  const jan28 = new Date(2026, 0, 28, 12, 0, 0).getTime();
  const jan5 = new Date(2026, 0, 5, 12, 0, 0).getTime();
  // fenêtre déjà ouverte : aucune annonce
  assert.equal(msUntilSpecialEventStart(jan29), null);
  // 12 heures avant l'ouverture (29 janvier à 00:00)
  assert.equal(msUntilSpecialEventStart(jan28), 43_200_000);
  // début du mois : ouverture le 29, au-delà de la fenêtre d'annonce de 7 jours
  assert.equal(msUntilSpecialEventStart(jan5), new Date(2026, 0, 29).getTime() - jan5);
  assert.ok((msUntilSpecialEventStart(jan5) ?? 0) > 7 * 86_400_000);
});

test("succès liés aux événements : déblocage par compteurs", () => {
  const player = createDefaultState(0);
  const base = createQuestProgress().counters;
  const unlockedFor = (counters: typeof base): string[] =>
    evaluateAchievements(
      {
        player,
        counters,
        missionsCleared: 0,
        miniGames: {},
        guild: null,
        vipActive: false,
        eventHistory: {},
      },
      createAchievementsState()
    ).unlocked;
  assert.ok(!unlockedFor(base).includes("event-first"));
  assert.ok(unlockedFor({ ...base, objectifs_evenement: 1 }).includes("event-first"));
  assert.ok(!unlockedFor({ ...base, objectifs_evenement: 4 }).includes("event-regular"));
  assert.ok(unlockedFor({ ...base, objectifs_evenement: 5 }).includes("event-regular"));
  assert.ok(unlockedFor({ ...base, convergences: 1 }).includes("convergence"));
  // succès de collection : un objectif pour chacun des huit événements
  const collectorFor = (eventHistory: Record<string, number>): string[] =>
    evaluateAchievements(
      {
        player,
        counters: base,
        missionsCleared: 0,
        miniGames: {},
        guild: null,
        vipActive: false,
        eventHistory,
      },
      createAchievementsState()
    ).unlocked;
  assert.ok(!collectorFor({}).includes("event-collector"));
  const seven = Object.fromEntries(EVENT_POOL.slice(0, 7).map((e) => [e.id, 2]));
  assert.ok(!collectorFor(seven).includes("event-collector"));
  const all = Object.fromEntries(EVENT_POOL.map((e) => [e.id, 1]));
  assert.ok(collectorFor(all).includes("event-collector"));
  for (const id of ["event-first", "event-regular", "convergence"]) {
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    assert.ok(a, id);
    assert.ok(a!.rewards.exp > 0 && a!.rewards.ryo > 0 && a!.rewards.fragments > 0, id);
  }
});

test("compteurs d'événements : enregistrement et persistance", () => {
  const quests0 = createQuestProgress();
  const r1 = recordQuestEvent(quests0, "objectifs_evenement", 1);
  assert.equal(r1.quests.counters.objectifs_evenement, 1);
  assert.equal(r1.quests.counters.convergences, 0);
  const r2 = recordQuestEvent(r1.quests, "convergences", 1);
  assert.equal(r2.quests.counters.convergences, 1);

  // aller-retour serialize/deserialize
  const save = createDefaultSave(W0);
  const withCounters = { ...save, quests: r2.quests };
  const back = deserialize(serialize(withCounters), W0);
  assert.equal(back.quests.counters.objectifs_evenement, 1);
  assert.equal(back.quests.counters.convergences, 1);

  // sauvegarde ancienne sans les nouvelles clés : normalisées à zéro
  const parsed = JSON.parse(serialize(withCounters)) as {
    quests: { counters: Record<string, unknown> };
  };
  delete parsed.quests.counters.objectifs_evenement;
  delete parsed.quests.counters.convergences;
  const migrated = deserialize(JSON.stringify(parsed), W0);
  assert.equal(migrated.quests.counters.objectifs_evenement, 0);
  assert.equal(migrated.quests.counters.convergences, 0);
});

test("calendrier lunaire : fenêtres hebdomadaires consécutives et déterministes", () => {
  const windows = upcomingEventWindows(W0, 4);
  assert.equal(windows.length, 4);
  // la première fenêtre est la semaine courante : lundi 5 janvier au lundi 12
  assert.equal(new Date(windows[0].start).getDay(), 1);
  assert.equal(windows[0].start, new Date(2026, 0, 5).getTime());
  assert.equal(windows[0].end, new Date(2026, 0, 12).getTime());
  // fenêtres consécutives d'une semaine, événements déterministes
  for (let i = 0; i < windows.length; i++) {
    assert.equal(windows[i].end - windows[i].start, 7 * 86_400_000);
    if (i > 0) assert.equal(windows[i].start, windows[i - 1].end);
    assert.equal(windows[i].event.id, eventFor(windows[i].start + 86_400_000).id);
  }
  // les quatre semaines couvrent quatre événements distincts de la rotation
  assert.equal(new Set(windows.map((w2) => w2.event.id)).size, 4);
});

test("calendrier lunaire : fenêtres de Convergence à venir", () => {
  // le 28 janvier (fenêtre non ouverte) : première fenêtre = 29-31 janvier
  const jan28 = new Date(2026, 0, 28, 12, 0, 0).getTime();
  const fromJan = upcomingConvergenceWindows(jan28, 2);
  assert.equal(fromJan.length, 2);
  assert.equal(fromJan[0].start, new Date(2026, 0, 29).getTime());
  assert.equal(fromJan[0].end, new Date(2026, 1, 1).getTime());
  // deuxième fenêtre : trois derniers jours de février 2026 (28 jours)
  assert.equal(fromJan[1].start, new Date(2026, 1, 26).getTime());
  assert.equal(fromJan[1].end, new Date(2026, 2, 1).getTime());
  // le 29 janvier (fenêtre active) : la fenêtre courante est bien incluse
  const jan29 = new Date(2026, 0, 29, 12, 0, 0).getTime();
  const active = upcomingConvergenceWindows(jan29, 2);
  assert.equal(active[0].start, new Date(2026, 0, 29).getTime());
  assert.ok(active[0].start <= jan29 && jan29 < active[0].end);
});

test("couleurs d'accent : un hexadécimal valide par événement, Convergence dominante", () => {
  const HEX = /^#[0-9a-f]{6}$/i;
  for (const e of EVENT_POOL) {
    assert.ok(HEX.test(e.color), `${e.id} : couleur invalide (${e.color})`);
  }
  assert.ok(HEX.test(FIN_DE_MOIS_EVENT.color));
  // hors fenêtre : la couleur de l'événement hebdomadaire est conservée
  const jan28 = new Date(2026, 0, 28, 12, 0, 0).getTime();
  assert.equal(activeEventFor(jan28).color, eventFor(jan28).color);
  // pendant la Convergence : la fusion prend la couleur de la Convergence
  const jan29 = new Date(2026, 0, 29, 12, 0, 0).getTime();
  assert.equal(activeEventFor(jan29).color, FIN_DE_MOIS_EVENT.color);
  assert.notEqual(activeEventFor(jan29).color, eventFor(jan29).color);
});

test("historique des événements : persistance et normalisation", () => {
  const save = createDefaultSave(W0);
  assert.deepEqual(save.eventHistory, {});
  // aller-retour avec un historique
  const history = { "evt-brasier": 3, "evt-dragon": 1 };
  const withHistory = { ...save, eventHistory: history };
  const back = deserialize(serialize(withHistory), W0);
  assert.deepEqual(back.eventHistory, history);
  // sauvegarde ancienne sans le champ : historique vide, sans perte
  const parsed = JSON.parse(serialize(withHistory)) as Record<string, unknown>;
  delete parsed.eventHistory;
  const migrated = deserialize(JSON.stringify(parsed), W0);
  assert.deepEqual(migrated.eventHistory, {});
  // valeurs aberrantes ignorées
  const junk = deserialize(
    JSON.stringify({ ...JSON.parse(serialize(withHistory)), eventHistory: { "evt-brasier": -2, foo: "bar", "evt-dragon": 2.7 } }),
    W0
  );
  assert.deepEqual(junk.eventHistory, { "evt-dragon": 2 });
});

test("fonds d'écran d'événement : SVG et data URI", () => {
  const HEX = /^#[0-9a-f]{6}$/i;
  // chaque événement du bassin possède une couleur et une icône exploitables
  for (const e of EVENT_POOL) {
    assert.ok(HEX.test(e.color), `couleur invalide pour ${e.id}`);
    assert.ok(e.icon.length >= 1, `icône manquante pour ${e.id}`);
    const svg = eventBackdropSvg(e.color, e.icon);
    assert.ok(svg.startsWith("<svg"), "le SVG doit commencer par <svg");
    assert.ok(svg.includes(e.color), "le SVG doit contenir la couleur");
    assert.ok(svg.includes(e.icon), "le SVG doit contenir l'icône");
    assert.ok(!svg.includes("<" + e.icon), "l'icône ne doit pas créer de balise");
    const uri = eventBackdropDataUri(e.color, e.icon);
    assert.ok(uri.startsWith("data:image/svg+xml,"), "data URI attendue");
    assert.ok(decodeURIComponent(uri.slice("data:image/svg+xml,".length)) === svg, "la data URI doit encoder le SVG");
  }
  // échappement des caractères XML
  const escaped = eventBackdropSvg("#123456", "a<b&c>");
  assert.ok(escaped.includes("a&lt;b&amp;c&gt;"), "échappement XML attendu");
  assert.ok(!escaped.includes("a<b"), "aucun chevron brut dans le texte");
});

test("effets sonores : module défensif sans navigateur", () => {
  assert.equal(sfxEnabled(), true, "le son est actif par défaut");
  // aucune erreur sous node sans window ni localStorage
  setSfxEnabled(false);
  setSfxEnabled(true);
  playClaimSfx();
  playAchievementSfx();
  assert.equal(typeof playClaimSfx, "function");
  assert.equal(typeof playAchievementSfx, "function");
});

test("musique d'ambiance : zones valides et module défensif sans navigateur", () => {
  const zones = Object.keys(AMBIENT_ZONES).sort();
  assert.deepEqual(zones, ["epreuves", "missions", "village"]);
  for (const [id, spec] of Object.entries(AMBIENT_ZONES)) {
    assert.ok(spec.stepMs > 0, `${id} : tempo positif`);
    assert.ok(spec.scale.length >= 5, `${id} : gamme fournie`);
    assert.ok(spec.pattern.length >= 8, `${id} : motif fourni`);
    for (const idx of spec.pattern) {
      assert.ok(idx === null || (idx >= 0 && idx < spec.scale.length), `${id} : indice ${idx} hors gamme`);
    }
    assert.ok(spec.gain > 0 && spec.gain <= 0.1, `${id} : volume raisonnable`);
  }
  // aucune erreur sous node sans window : la boucle ne démarre pas
  setAmbientZone("village");
  assert.equal(ambientZone(), "village");
  stopAmbient();
  primeAmbientAudio();
  resumeAmbientIfEnabled();
  setAmbientZone("epreuves");
  assert.equal(ambientZone(), "epreuves");
  stopAmbient();
});

test("rappels locaux : première exécution silencieuse puis changement d'événement", () => {
  assert.equal(notifEnabled(), false, "rappels inactifs par défaut");
  setNotifEnabled(true);
  setNotifEnabled(false);
  const midFeb = new Date(2026, 1, 10, 12, 0, 0).getTime();
  // première exécution : enregistrement sans notification
  const first = computeEventReminders(midFeb, loadReminderSeen());
  assert.equal(first.reminders.length, 0);
  assert.equal(first.next.eventId, eventFor(midFeb).id);
  // semaine suivante : événement différent, rappel émis
  const nextWeek = midFeb + 7 * 86_400_000;
  const changed = computeEventReminders(nextWeek, first.next);
  assert.equal(changed.reminders.length, 1);
  assert.ok(changed.reminders[0].title.includes(eventFor(nextWeek).name));
  assert.equal(changed.next.eventId, eventFor(nextWeek).id);
  // même semaine : aucun rappel
  const same = computeEventReminders(nextWeek + 3_600_000, changed.next);
  assert.equal(same.reminders.length, 0);
});

test("rappels locaux : approche puis ouverture de la Convergence", () => {
  // 28 janvier 2026 : la fenêtre s'ouvre le 29 à minuit, soit dans 12 h
  const t28 = new Date(2026, 0, 28, 12, 0, 0).getTime();
  assert.ok(!specialEventActive(t28));
  const ms = msUntilSpecialEventStart(t28);
  assert.ok(ms !== null && ms <= CONVERGENCE_APPROACH_MS);
  const seen0 = { eventId: eventFor(t28).id, convergenceOpen: false, convergenceAnnounced: null };
  const approach = computeEventReminders(t28, seen0);
  assert.equal(approach.reminders.length, 1);
  assert.ok(approach.reminders[0].title.includes("approche"), "rappel d'approche attendu");
  assert.ok(approach.reminders[0].body.includes("heures"));
  // seconde vérification dans la même fenêtre : pas de doublon
  const again = computeEventReminders(t28 + 3_600_000, approach.next);
  assert.equal(again.reminders.length, 0);
  // 29 janvier : la Convergence est ouverte
  const t29 = new Date(2026, 0, 29, 12, 0, 0).getTime();
  assert.ok(specialEventActive(t29));
  const opened = computeEventReminders(t29, approach.next);
  assert.equal(opened.reminders.length, 1);
  assert.ok(opened.reminders[0].title.includes(FIN_DE_MOIS_EVENT.name));
  assert.equal(opened.next.convergenceOpen, true);
  // vérifications suivantes pendant la fenêtre : silence
  const steady = computeEventReminders(t29 + 3_600_000, opened.next);
  assert.equal(steady.reminders.length, 0);
  // point d'entrée navigateur : no-op sans window, sans erreur
  checkEventReminders(t29);
});

test("thème : préférences, résolution et cycle sans navigateur", () => {
  assert.equal(getThemePref(), "auto", "préférence automatique par défaut");
  setThemePref("light");
  setThemePref("dark");
  setThemePref("auto");
  assert.equal(resolveTheme("light"), "light");
  assert.equal(resolveTheme("dark"), "dark");
  // sans navigateur, le système est réputé sombre
  assert.equal(resolveTheme("auto"), "dark");
  assert.equal(applyTheme("light"), "light");
  assert.equal(applyTheme("auto"), "dark");
  // cycle : auto, clair, sombre, puis de nouveau auto
  assert.equal(nextThemePref("auto"), "light");
  assert.equal(nextThemePref("light"), "dark");
  assert.equal(nextThemePref("dark"), "auto");
});

test("statistiques d'événements : total, meilleur événement et série hebdomadaire", () => {
  const now = new Date(2026, 1, 10, 12, 0, 0).getTime();
  const week = (offset: number) => weekKeyOf(now - offset * 7 * 86_400_000);
  const history = { "evt-brasier": 3, "evt-dragon": 3 };
  const claims = { [week(0)]: 2, [week(1)]: 1, [week(3)]: 3 };
  const stats = eventStats(history, claims, now);
  assert.equal(stats.totalClaims, 6);
  // égalité : le premier du basson l'emporte (parcours déterministe)
  assert.equal(stats.bestEventId, "evt-brasier");
  assert.equal(stats.bestEventClaims, 3);
  assert.equal(stats.weekly.length, 8);
  assert.equal(stats.weekly[7].week, week(0));
  assert.equal(stats.weekly[7].claims, 2);
  assert.equal(stats.weekly[6].claims, 1);
  assert.equal(stats.weekly[5].claims, 0, "semaine sans réclamation");
  assert.equal(stats.weekly[4].claims, 3);
  // 4 semaines actives (de la plus ancienne réclamation à la semaine courante), 3 avec réclamation
  assert.equal(stats.weeksActive, 4);
  assert.equal(stats.participationPct, 75);
  // historique vide : aucun meilleur événement, aucune participation
  const empty = eventStats({}, {}, now);
  assert.equal(empty.totalClaims, 0);
  assert.equal(empty.bestEventId, null);
  assert.equal(empty.weeksActive, 0);
  assert.equal(empty.participationPct, 0);
  assert.ok(empty.weekly.every((w) => w.claims === 0));
});

test("journal hebdomadaire : persistance et normalisation", () => {
  const save = createDefaultSave(W0);
  assert.deepEqual(save.eventClaimsByWeek, {});
  // aller-retour avec un journal
  const now = new Date(2026, 1, 10, 12, 0, 0).getTime();
  const log = { [weekKeyOf(now)]: 2, [weekKeyOf(now - 7 * 86_400_000)]: 1 };
  const withLog = { ...save, eventClaimsByWeek: log };
  const back = deserialize(serialize(withLog), W0);
  assert.deepEqual(back.eventClaimsByWeek, log);
  // sauvegarde ancienne sans le champ : journal vide, sans perte
  const parsed = JSON.parse(serialize(withLog)) as Record<string, unknown>;
  delete parsed.eventClaimsByWeek;
  const migrated = deserialize(JSON.stringify(parsed), W0);
  assert.deepEqual(migrated.eventClaimsByWeek, {});
  // valeurs aberrantes ignorées
  const junk = deserialize(
    JSON.stringify({ ...JSON.parse(serialize(withLog)), eventClaimsByWeek: { "2026-W07": -2, foo: "bar", "2026-W08": 2.7 } }),
    W0
  );
  assert.deepEqual(junk.eventClaimsByWeek, { "2026-W08": 2 });
});


// ---------------------------------------------------------------------------
// Boutique d'échange de fragments
// ---------------------------------------------------------------------------

test("échange : bourse au cours du jour, indexée niveau et sceaux", () => {
  const now = Date.now();
  // coûts et produits indexés sur le niveau
  assert.equal(bourseCost(1), 40);
  assert.equal(bourseCost(40), 140);
  assert.equal(bourseRyo(1, 0), 690);
  assert.equal(bourseRyo(40, 0), 4200);
  // chaque sceau améliore le cours de 5 %, plafonné à 20 sceaux
  assert.equal(bourseRyo(10, 4), Math.round(1500 * 1.2));
  assert.equal(bourseRyo(10, 25), Math.round(1500 * 2));
  const ctx = { fragments: 100, level: 10, seals: 4, owned: [], expEndsAt: null, now };
  const r = exchangeFragments("bourse", ctx);
  assert.ok(r.ok && r.kind === "bourse");
  if (r.ok && r.kind === "bourse") {
    assert.equal(r.cost, bourseCost(10));
    assert.equal(r.ryo, bourseRyo(10, 4));
  }
  // fonds insuffisants refusés
  const broke = exchangeFragments("bourse", { ...ctx, fragments: bourseCost(10) - 1 });
  assert.ok(!broke.ok);
});

test("échange : coffre tire un article vendable non possédé", () => {
  const now = Date.now();
  const ctx = { fragments: 500, level: 5, seals: 0, owned: [], expEndsAt: null, now };
  const r = exchangeFragments("coffre", ctx, () => 0);
  assert.ok(r.ok && r.kind === "coffre");
  if (r.ok && r.kind === "coffre") {
    assert.equal(r.cost, coffreCost(5));
    assert.equal(typeof r.itemId, "string");
    assert.ok(r.itemId.length > 0);
  }
  // tirage déterministe : même rng, même article
  const r2 = exchangeFragments("coffre", ctx, () => 0);
  assert.deepEqual(r2, r);
  // article déjà possédé exclu du tirage
  const first = r.ok && r.kind === "coffre" ? r.itemId : "";
  const shifted = exchangeFragments("coffre", { ...ctx, owned: [first] }, () => 0);
  assert.ok(shifted.ok && shifted.kind === "coffre" && shifted.itemId !== first);
  // tout possédé : refus explicite
  const allIds = shopStock().filter((i) => i.price > 0).map((i) => i.id);
  const hoarder = exchangeFragments("coffre", { ...ctx, fragments: 99999, owned: allIds }, () => 0);
  assert.ok(!hoarder.ok);
});

test("échange : ferveur à coût fixe, empilement sur un booster actif", () => {
  const now = 1_000_000;
  const ctx = { fragments: 200, level: 1, seals: 0, owned: [], expEndsAt: null, now };
  const r = exchangeFragments("ferveur", ctx);
  assert.ok(r.ok && r.kind === "ferveur");
  if (r.ok && r.kind === "ferveur") {
    assert.equal(r.cost, FERVEUR_COST);
    assert.equal(r.expEndsAt, now + FERVEUR_MS);
  }
  // empilement : la nouvelle durée prolonge un booster déjà actif
  const stacked = exchangeFragments("ferveur", { ...ctx, expEndsAt: now + 600_000 });
  assert.ok(stacked.ok && stacked.kind === "ferveur" && stacked.expEndsAt === now + 600_000 + FERVEUR_MS);
  // fonds insuffisants refusés
  const broke = exchangeFragments("ferveur", { ...ctx, fragments: FERVEUR_COST - 1 });
  assert.ok(!broke.ok);
});

test("échange : offre inconnue refusée", () => {
  const ctx = { fragments: 9999, level: 1, seals: 0, owned: [], expEndsAt: null, now: Date.now() };
  const r = exchangeFragments("inconnu" as never, ctx);
  assert.ok(!r.ok);
});

// ---------------------------------------------------------------------------
// Journal de bord de campagne
// ---------------------------------------------------------------------------

test("chronique : ajout en tête et plafonnement à 30 entrées", () => {
  let list = createChronicle();
  assert.equal(list.length, 0);
  for (let i = 0; i < CHRONICLE_CAP + 10; i++) {
    list = pushChronicle(list, { at: 1000 + i, kind: "victoire", text: "Exploit " + i });
  }
  assert.equal(list.length, CHRONICLE_CAP);
  assert.equal(list[0].text, "Exploit " + (CHRONICLE_CAP + 9));
  // plafond personnalisé
  const short = pushChronicle(list, { at: 2000, kind: "eveil", text: "Éveil." }, 5);
  assert.equal(short.length, 5);
  assert.equal(short[0].text, "Éveil.");
});

test("chronique : normalisation filtre les entrées invalides", () => {
  assert.equal(normalizeChronicle(null).length, 0);
  assert.equal(normalizeChronicle("foo").length, 0);
  const cleaned = normalizeChronicle([
    { at: 100, kind: "victoire", text: "Valide." },
    { at: 0, kind: "victoire", text: "At invalide." },
    { at: -5, kind: "eveil", text: "At négatif." },
    { at: 200, kind: "inconnu", text: "Kind invalide." },
    { at: 300, kind: "convergence", text: "" },
    { at: 400, kind: "evenement", text: "x".repeat(200) },
    "pas un objet",
    null,
  ]);
  assert.equal(cleaned.length, 2);
  assert.equal(cleaned[0].text, "Valide.");
  assert.equal(cleaned[1].text.length, 120);
});

test("persistance : chronique et boosters font l'aller-retour sauvegarde", () => {
  const W0 = Date.now();
  const save = createDefaultSave(W0);
  assert.deepEqual(save.chronicle, []);
  assert.deepEqual(save.boosters, { expEndsAt: null });
  const entry = { at: W0, kind: "evenement" as const, text: "Objectif réclamé : Lune du Renard." };
  const withChronicle = {
    ...save,
    chronicle: pushChronicle(save.chronicle, entry),
    boosters: { expEndsAt: W0 + 3_600_000 },
  };
  const back = deserialize(serialize(withChronicle), W0);
  assert.deepEqual(back.chronicle, [entry]);
  assert.deepEqual(back.boosters, { expEndsAt: W0 + 3_600_000 });
  // sauvegarde ancienne sans les champs : chronique vide, aucun booster
  const parsed = JSON.parse(serialize(withChronicle)) as Record<string, unknown>;
  delete parsed.chronicle;
  delete parsed.boosters;
  const migrated = deserialize(JSON.stringify(parsed), W0);
  assert.deepEqual(migrated.chronicle, []);
  assert.deepEqual(migrated.boosters, { expEndsAt: null });
  // valeurs aberrantes ignorées
  const junk = deserialize(
    JSON.stringify({
      ...parsed,
      chronicle: [{ at: -1, kind: "victoire", text: "non" }, { at: 5, kind: "foo", text: "non" }, "junk"],
      boosters: { expEndsAt: "plus tard" },
    }),
    W0
  );
  assert.deepEqual(junk.chronicle, []);
  assert.deepEqual(junk.boosters, { expEndsAt: null });
});
