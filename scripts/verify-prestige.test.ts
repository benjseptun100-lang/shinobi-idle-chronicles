/**
 * Vérification de l'Éveil du Kage (prestige) : module pur, intégration à la
 * sauvegarde, bonus de statistiques et d'expérience. Exécutable sans
 * dépendance via `node --experimental-strip-types --test
 * scripts/verify-prestige.test.ts`.
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  canPrestige,
  createPrestigeState,
  normalizePrestige,
  PRESTIGE_LEVEL,
  prestigeExpBonusPct,
  prestigeExpMultiplier,
  prestigeStatBonusPct,
  prestigeStatMultiplier,
  sealsForPrestige,
  TRIAL_IDS,
} from "../src/lib/prestige.ts";
import { createDefaultState, gainExp } from "../src/lib/game.ts";
import { computeStats, emptyEquipped } from "../src/lib/rpg.ts";
import { createDefaultSave, deserialize, serialize } from "../src/lib/game-save.ts";
import {
  CRAFT_SEALS,
  CRAFT_UNLOCK_PRESTIGE,
  craftBonusPct,
  craftCost,
  craftExpBonusPct,
  craftFragmentsMultiplier,
  craftRyoMultiplier,
  craftSeal,
  craftStatBonusPct,
  craftedOf,
  createCraftState,
  findCraftSeal,
  normalizeCraftState,
} from "../src/lib/seal-craft.ts";

function playerAtLevel(level: number) {
  return { ...createDefaultState(42), level, exp: 0 };
}

// ---------------------------------------------------------------------------
// Module pur
// ---------------------------------------------------------------------------

test("l'éveil exige le niveau du sommet et la victoire sur l'épreuve III", () => {
  const trials = [...TRIAL_IDS];
  assert.equal(PRESTIGE_LEVEL, 40);
  assert.equal(trials.length, 3);
  assert.equal(trials[2], "t3-epreuve-kage");
  assert.equal(canPrestige(playerAtLevel(39), trials), false, "niveau insuffisant");
  assert.equal(canPrestige(playerAtLevel(40), []), false, "épreuve III non accomplie");
  assert.equal(
    canPrestige(playerAtLevel(40), trials),
    true,
    "niveau 40 et épreuve III remportée"
  );
  assert.equal(canPrestige(playerAtLevel(45), trials.slice(0, 2)), false);
});

test("les sceaux gagnés valent un plus un par épreuve du Kage remportée", () => {
  assert.equal(sealsForPrestige([]), 1);
  assert.equal(sealsForPrestige(["t1-epreuve-brasier"]), 2);
  assert.equal(sealsForPrestige([...TRIAL_IDS]), 4);
  assert.equal(sealsForPrestige(["m1-patrouille", ...TRIAL_IDS]), 4, "seules les épreuves comptent");
});

test("les bonus par sceau sont de +2 % de statistiques et +5 % d'expérience", () => {
  assert.equal(prestigeStatBonusPct(0), 0);
  assert.equal(prestigeStatBonusPct(4), 8);
  assert.equal(prestigeExpBonusPct(4), 20);
  assert.equal(prestigeStatMultiplier(4), 1.08);
  assert.equal(prestigeExpMultiplier(4), 1.2);
  // Robustesse : valeurs négatives ou fractionnaires neutralisées.
  assert.equal(prestigeStatBonusPct(-3), 0);
  assert.equal(prestigeStatBonusPct(2.7), 4);
});

test("normalizePrestige tolère les formats anciens et les valeurs aberrantes", () => {
  assert.deepEqual(normalizePrestige(undefined), { seals: 0, count: 0 });
  assert.deepEqual(normalizePrestige(null), { seals: 0, count: 0 });
  assert.deepEqual(normalizePrestige({}), { seals: 0, count: 0 });
  assert.deepEqual(normalizePrestige({ seals: 7, count: 2 }), { seals: 7, count: 2 });
  assert.deepEqual(normalizePrestige({ seals: -5, count: 1.9 }), { seals: 0, count: 1 });
  assert.deepEqual(normalizePrestige("invalide"), { seals: 0, count: 0 });
  assert.deepEqual(createPrestigeState(), { seals: 0, count: 0 });
});

// ---------------------------------------------------------------------------
// Intégration : statistiques et expérience
// ---------------------------------------------------------------------------

test("computeStats applique +2 % de statistiques par sceau", () => {
  const player = createDefaultState(42);
  const bare = computeStats(player, emptyEquipped(), {});
  const sealed = computeStats(player, emptyEquipped(), {}, 10);
  assert.equal(sealed.force, Math.floor(bare.force * 1.2));
  assert.equal(sealed.endurance, Math.floor(bare.endurance * 1.2));
  assert.ok(sealed.force > bare.force, "les sceaux renforcent le joueur");
  // Sans sceau, le comportement historique est inchangé.
  assert.equal(computeStats(player, emptyEquipped(), {}, 0).force, bare.force);
});

test("gainExp applique le bonus d'expérience des sceaux", () => {
  const player = createDefaultState(42);
  const base = gainExp(player, 1000);
  const boosted = gainExp(player, 1000, 25);
  // +25 % d'exp équivaut exactement à saisir 1250 d'exp.
  const reference = gainExp(player, 1250);
  assert.equal(boosted.state.exp, reference.state.exp);
  assert.equal(boosted.state.level, reference.state.level);
  assert.ok(boosted.state.level > base.state.level, "le bonus accélère la progression");
  // Bonus nul : comportement inchangé.
  assert.equal(gainExp(player, 1000, 0).state.exp, base.state.exp);
});

// ---------------------------------------------------------------------------
// Persistance
// ---------------------------------------------------------------------------

test("la sauvegarde par défaut contient un état de prestige vierge", () => {
  const save = createDefaultSave(0);
  assert.deepEqual(save.prestige, { seals: 0, count: 0 });
});

test("serialize puis deserialize préserve les sceaux", () => {
  const save = createDefaultSave(0);
  save.prestige = { seals: 9, count: 3 };
  const restored = deserialize(serialize(save), 0);
  assert.deepEqual(restored.prestige, { seals: 9, count: 3 });
});

test("une sauvegarde antérieure au prestige est normalisée sans perte", () => {
  const save = createDefaultSave(0);
  save.prestige = { seals: 5, count: 2 };
  const json = serialize(save);
  const legacy = JSON.parse(json);
  delete legacy.prestige;
  const restored = deserialize(JSON.stringify(legacy), 0);
  assert.deepEqual(restored.prestige, { seals: 0, count: 0 });
  assert.equal(restored.player.pseudo, save.player.pseudo, "le reste de la partie est intact");
});


// ---------------------------------------------------------------------------
// Artisanat de sceaux (prestige secondaire)
// ---------------------------------------------------------------------------

test("l'atelier propose quatre voies plafonnées à dix sceaux", () => {
  assert.equal(CRAFT_SEALS.length, 4);
  for (const seal of CRAFT_SEALS) {
    assert.equal(seal.max, 10);
    assert.equal(seal.bonusPerSeal, 1);
    assert.ok(seal.baseCost.ryo > 0 && seal.baseCost.fragments > 0);
    assert.equal(findCraftSeal(seal.id).id, seal.id);
  }
  assert.equal(CRAFT_UNLOCK_PRESTIGE, 1);
});

test("le coût de gravure croît linéairement avec les sceaux déjà gravés", () => {
  const seal = findCraftSeal("vigueur");
  assert.deepEqual(craftCost(seal, 0), { ryo: 4000, fragments: 15 });
  assert.deepEqual(craftCost(seal, 1), { ryo: 8000, fragments: 30 });
  assert.deepEqual(craftCost(seal, 9), { ryo: 40000, fragments: 150 });
});

test("la gravure exige un éveil, des fonds et respecte le plafond", () => {
  const ctx = { ryo: 100000, fragments: 1000, prestigeCount: 0, crafted: 0 };
  // Sans éveil du Kage : atelier scellé.
  const locked = craftSeal("vigueur", ctx);
  assert.ok(!locked.ok);
  // Avec un éveil : gravure possible.
  const ok = craftSeal("vigueur", { ...ctx, prestigeCount: 1 });
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.deepEqual(ok.cost, { ryo: 4000, fragments: 15 });
    assert.equal(ok.total, 1);
  }
  // Fonds insuffisants : refus.
  const broke = craftSeal("vigueur", { ryo: 3999, fragments: 1000, prestigeCount: 1, crafted: 0 });
  assert.ok(!broke.ok);
  const brokeFrag = craftSeal("vigueur", { ryo: 100000, fragments: 14, prestigeCount: 1, crafted: 0 });
  assert.ok(!brokeFrag.ok);
  // Voie achevée : refus au plafond.
  const capped = craftSeal("vigueur", { ryo: 10 ** 9, fragments: 10 ** 6, prestigeCount: 1, crafted: 10 });
  assert.ok(!capped.ok);
  // Sceau inconnu : rejet.
  assert.throws(() => craftSeal("inconnu" as never, ctx), /inconnu/);
});

test("chaque voie accorde son bonus : statistiques, exp, fragments, ryō", () => {
  const state = { seals: { vigueur: 10, sagacite: 4, ferveur: 7, fortune: 2 } };
  assert.equal(craftedOf(state, "vigueur"), 10);
  assert.equal(craftedOf(state, "sagacite"), 4);
  assert.equal(craftedOf(createCraftState(), "vigueur"), 0);
  assert.equal(craftStatBonusPct(state), 10);
  assert.equal(craftExpBonusPct(state), 4);
  assert.equal(craftFragmentsMultiplier(state), 1.07);
  assert.equal(craftRyoMultiplier(state), 1.02);
  assert.equal(craftBonusPct(createCraftState(), "fortune"), 0);
});

test("computeStats applique le bonus des Sceaux de Vigueur", () => {
  const player = playerAtLevel(20);
  const base = computeStats(player, emptyEquipped(), {}, 0, 0);
  const boosted = computeStats(player, emptyEquipped(), {}, 0, 10);
  assert.ok(boosted.force > base.force);
  // Dix Sceaux de Vigueur (+10 %) équivalent exactement à cinq sceaux du Kage (+2 % chacun).
  const viaPrestige = computeStats(player, emptyEquipped(), {}, 5, 0);
  assert.equal(boosted.force, viaPrestige.force);
  assert.equal(boosted.endurance, viaPrestige.endurance);
});

test("normalizeCraftState tolère les formats anciens et les valeurs aberrantes", () => {
  assert.deepEqual(normalizeCraftState(undefined), { seals: {} });
  assert.deepEqual(normalizeCraftState(null), { seals: {} });
  const cleaned = normalizeCraftState({ seals: { vigueur: 3.9, sagacite: -2, inconnu: 5 } });
  assert.deepEqual(cleaned, { seals: { vigueur: 3 } });
  // Plafond par voie respecté.
  const capped = normalizeCraftState({ seals: { vigueur: 99 } });
  assert.deepEqual(capped, { seals: { vigueur: 10 } });
  const junk = normalizeCraftState({ seals: "non" });
  assert.deepEqual(junk, { seals: {} });
});

test("persistance : l'artisanat fait l'aller-retour sauvegarde et migre sans perte", () => {
  const save = createDefaultSave(0);
  assert.deepEqual(save.craft, { seals: {} });
  save.craft = { seals: { vigueur: 2, fortune: 5 } };
  const restored = deserialize(serialize(save), 0);
  assert.deepEqual(restored.craft, { seals: { vigueur: 2, fortune: 5 } });
  // Sauvegarde antérieure à l'atelier : état vierge, sans perte.
  const legacy = JSON.parse(serialize(save));
  delete legacy.craft;
  const migrated = deserialize(JSON.stringify(legacy), 0);
  assert.deepEqual(migrated.craft, { seals: {} });
  assert.equal(migrated.player.pseudo, save.player.pseudo, "le reste de la partie est intact");
  // Valeurs aberrantes ignorées au chargement.
  const junk = deserialize(JSON.stringify({ ...legacy, craft: { seals: { vigueur: "beaucoup" } } }), 0);
  assert.deepEqual(junk.craft, { seals: {} });
});
