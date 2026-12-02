/**
 * Garde anti-dérive de l'équilibrage des missions : vérifie que la courbe de
 * mise à l'échelle (missionScale) et les statistiques de référence des
 * missions produisent des combats conformes aux intentions de design mesurées
 * par scripts/calibrate-missions.mjs. Exécutable sans dépendance via
 * `node --experimental-strip-types --test scripts/verify-balance.test.ts`.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultState, gainExp, addRyo, NINJAS, findNinja } from "../src/lib/game.ts";
import { computeStats, emptyEquipped } from "../src/lib/rpg.ts";
import { MISSIONS, createCombat, resolveTurn, missionScale, affinityMultiplier } from "../src/lib/combat.ts";
import { teamSynergy } from "../src/lib/ninja-progression.ts";

/** Générateur déterministe mulberry32 (même politique que le banc). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Joueur du banc : trois ninjas, grades cohérents avec le niveau. */
function benchPlayer(level: number) {
  let p = createDefaultState(1_800_000_000_000);
  p = addRyo(p, 10_000_000);
  p = gainExp(p, 10_000_000).state;
  p = { ...p, level, exp: 0 };
  const team = NINJAS.slice(0, 3).map((n) => n.id);
  const grades: Record<string, number> = {};
  for (const id of team) grades[id] = Math.max(1, Math.min(5, 1 + Math.floor(level / 8)));
  return { ...p, ninjas: team, team, ninjaGrades: grades };
}

/** Joueur débutant : `teamSize` ninjas de grade 1, sans équipement. */
function freshPlayer(level: number, teamSize: number) {
  let p = createDefaultState(42);
  p = { ...p, level, exp: 0 };
  const team = NINJAS.slice(0, teamSize).map((n) => n.id);
  const grades: Record<string, number> = {};
  for (const id of team) grades[id] = 1;
  return { ...p, ninjas: team, team, ninjaGrades: grades };
}

/** Équipement de fin de partie (quatre pièces améliorées au niveau 5). */
const ENDGAME_GEAR = {
  equipped: {
    arme: "katana-brume",
    artefact: "sceau-pierre",
    tenue: "armure-plaques",
    talisman: "talisman-kage",
  },
  levels: {
    "katana-brume": 5,
    "sceau-pierre": 5,
    "armure-plaques": 5,
    "talisman-kage": 5,
  } as Record<string, number>,
};

type Player = ReturnType<typeof benchPlayer>;

/** Mène un combat avec la politique du banc ; renvoie issue, tours, PV perdus.
 * Par défaut le meneur est le premier ninja (jeu non averti) ; avec
 * `bestLead`, il est choisi pour la meilleure affinité élémentaire contre
 * l'ennemi, comme un joueur expert qui adapte son équipe. */
function fight(
  player: Player,
  missionIndex: number,
  gear: { equipped: ReturnType<typeof emptyEquipped>; levels: Record<string, number> },
  seed = 42,
  bestLead = false
) {
  const mission = MISSIONS[missionIndex];
  const stats = computeStats(player, gear.equipped, gear.levels);
  const candidates = player.team.map((id) => findNinja(id)).filter(Boolean);
  const lead = bestLead
    ? [...candidates].sort(
        (a, b) =>
          affinityMultiplier(b.element, mission.enemy.element) -
          affinityMultiplier(a.element, mission.enemy.element)
      )[0]
    : candidates[0];
  const synergy = teamSynergy(player.team, NINJAS);
  let combat = createCombat({
    mission,
    playerLevel: player.level,
    stats,
    lead: lead ? { name: lead.name, element: lead.element, jutsu: lead.jutsu } : null,
    teamSize: player.team.length,
    synergy,
  });
  const rng = mulberry32(seed);
  let turns = 0;
  while (combat.status === "active" && turns < 80) {
    turns += 1;
    const hpRatio = combat.player.hp / combat.player.hpMax;
    const action =
      hpRatio < 0.35 && combat.healUses > 0
        ? "soin"
        : combat.player.chakra >= (combat.player.jutsu?.chakraCost ?? 999)
          ? "jutsu"
          : "attaque";
    combat = resolveTurn(combat, action, rng).state;
  }
  const hpLostPct = Math.round((1 - combat.player.hp / combat.player.hpMax) * 100);
  return { result: combat.status, turns, hpLostPct };
}

const BARE = { equipped: emptyEquipped(), levels: {} as Record<string, number> };

function findMissionIndex(id: string): number {
  const i = MISSIONS.findIndex((m) => m.id === id);
  assert.ok(i >= 0, `mission ${id} présente`);
  return i;
}

// ---------------------------------------------------------------------------
// Courbe de mise à l'échelle
// ---------------------------------------------------------------------------

test("missionScale vaut exactement 1 au niveau de déblocage", () => {
  for (const m of MISSIONS) {
    const s = missionScale(m.unlockLevel, m.unlockLevel);
    assert.equal(s.hp, 1);
    assert.equal(s.atk, 1);
  }
});

test("missionScale croît avec le niveau du joueur et ralentit au-delà du rang Kage", () => {
  const s20 = missionScale(20, 10);
  const s30 = missionScale(30, 10);
  const s40 = missionScale(40, 10);
  const s50 = missionScale(50, 10);
  assert.ok(s20.hp > 1 && s30.hp > s20.hp && s40.hp > s30.hp, "croissance monotone");
  assert.ok(s50.hp > s40.hp, "croissance au-delà du plafond de rang");
  // Au-delà de 40, seul le terme linéaire subsiste : la courbe ralentit
  // franchement (10 niveaux après le plafond font progresser moins que
  // 10 niveaux avant le plafond).
  const stepBeforeCap = s40.hp - s30.hp;
  const stepAfterCap = s50.hp - s40.hp;
  assert.ok(
    stepAfterCap < stepBeforeCap,
    `ralentissement au-delà du plafond (${stepAfterCap.toFixed(3)} < ${stepBeforeCap.toFixed(3)})`
  );
});

test("les statistiques affichées au déblocage sont les statistiques de référence", () => {
  const m = MISSIONS[findMissionIndex("m5-ombre")];
  const combat = createCombat({
    mission: m,
    playerLevel: m.unlockLevel,
    stats: { force: 50, agilite: 30, chakra: 30, endurance: 40 },
    lead: null,
  });
  assert.equal(combat.enemy.hpMax, m.enemy.hp);
  assert.equal(combat.enemy.atk, m.enemy.atk);
});

// ---------------------------------------------------------------------------
// Début de partie : les missions D restent des combats, pas des formalités
// ---------------------------------------------------------------------------

test("m1 est tendue mais remportable par un joueur seul de niveau 1", () => {
  const m1 = findMissionIndex("m1-patrouille");
  for (const seed of [7, 42, 123]) {
    const r = fight(freshPlayer(1, 1), m1, BARE, seed);
    assert.equal(r.result, "victory", `graine ${seed} : victoire attendue`);
    assert.ok(r.turns >= 8, `graine ${seed} : combat non trivial (${r.turns} tours)`);
    assert.ok(r.hpLostPct >= 35, `graine ${seed} : tension réelle (${r.hpLostPct} % PV perdus)`);
  }
});

test("m1 devient confortable avec un deuxième ninja (synergie récompensée)", () => {
  const m1 = findMissionIndex("m1-patrouille");
  const r = fight(freshPlayer(1, 2), m1, BARE, 42);
  assert.equal(r.result, "victory");
  assert.ok(r.turns <= 8, `combat rapide (${r.turns} tours)`);
  assert.ok(r.hpLostPct <= 35, `marge de manœuvre (${r.hpLostPct} % PV perdus)`);
});

test("m4 au déblocage est un vrai combat de rang C", () => {
  const m4 = findMissionIndex("m4-pont");
  const r = fight(freshPlayer(9, 3), m4, BARE, 42);
  assert.equal(r.result, "victory");
  assert.ok(r.turns >= 5, `combat consistant (${r.turns} tours)`);
  assert.ok(r.hpLostPct >= 25, `pression réelle (${r.hpLostPct} % PV perdus)`);
});

// ---------------------------------------------------------------------------
// Fin de partie : le rang S exige de la préparation
// ---------------------------------------------------------------------------

test("m7 (rang A) au déblocage reste un mur pour un joueur sans équipement", () => {
  const m7 = findMissionIndex("m7-garde");
  const r = fight(benchPlayer(25), m7, BARE, 42);
  assert.equal(r.result, "victory");
  assert.ok(r.turns >= 5, `combat long (${r.turns} tours)`);
  assert.ok(r.hpLostPct >= 35, `coût élevé (${r.hpLostPct} % PV perdus)`);
});

test("m8 (rang S) est perdue sans équipement et gagnée de justesse avec", () => {
  const m8 = findMissionIndex("m8-demon");
  const bare = fight(benchPlayer(30), m8, BARE, 42);
  assert.equal(bare.result, "defeat", "le rang S exige de la préparation");
  const geared = fight(benchPlayer(30), m8, ENDGAME_GEAR, 42);
  assert.equal(geared.result, "victory");
  assert.ok(geared.turns >= 6, `combat d'endurance (${geared.turns} tours)`);
  assert.ok(geared.hpLostPct >= 25 && geared.hpLostPct <= 75, `victoire chèrement acquise (${geared.hpLostPct} % PV perdus)`);
});

test("m10, le boss final, tombe mais laisse des marques", () => {
  const m10 = findMissionIndex("m10-kage");
  const bare = fight(benchPlayer(34), m10, BARE, 42);
  assert.equal(bare.result, "defeat", "impossible sans préparation");
  const geared = fight(benchPlayer(34), m10, ENDGAME_GEAR, 42);
  assert.equal(geared.result, "victory");
  assert.ok(geared.turns >= 6, `combat d'endurance (${geared.turns} tours)`);
  assert.ok(geared.hpLostPct >= 25, `le boss final marque le joueur (${geared.hpLostPct} % PV perdus)`);
});

test("une vieille mission ne devient jamais une formalité absolue", () => {
  const m3 = findMissionIndex("m3-escorte");
  const r = fight(benchPlayer(34), m3, BARE, 42);
  assert.equal(r.result, "victory");
  assert.ok(r.turns >= 3, `la mission garde une résistance (${r.turns} tours)`);
});

// ---------------------------------------------------------------------------
// Épreuves du Kage : le sommet du jeu, au-delà du boss final
// ---------------------------------------------------------------------------

test("l'épreuve I reste au-delà d'un joueur sans équipement et récompense la préparation", () => {
  const t1 = findMissionIndex("t1-epreuve-brasier");
  const bare = fight(benchPlayer(36), t1, BARE, 42, true);
  assert.equal(bare.result, "defeat", "l'épreuve exige un équipement");
  const geared = fight(benchPlayer(36), t1, ENDGAME_GEAR, 42, true);
  assert.equal(geared.result, "victory");
  assert.ok(geared.turns >= 8, `combat d'endurance (${geared.turns} tours)`);
  assert.ok(geared.hpLostPct >= 35, `victoire chèrement acquise (${geared.hpLostPct} % PV perdus)`);
});

test("l'épreuve III, le sommet, ne tombe qu'au prix d'un combat exténuant", () => {
  const t3 = findMissionIndex("t3-epreuve-kage");
  const bare = fight(benchPlayer(40), t3, BARE, 42, true);
  assert.equal(bare.result, "defeat", "impossible sans préparation complète");
  const geared = fight(benchPlayer(40), t3, ENDGAME_GEAR, 42, true);
  assert.equal(geared.result, "victory");
  assert.ok(geared.turns >= 10, `combat d'endurance (${geared.turns} tours)`);
  assert.ok(geared.hpLostPct >= 50, `le sommet marque le joueur (${geared.hpLostPct} % PV perdus)`);
});

test("les épreuves progressent en difficulté et en récompenses", () => {
  const ids = ["t1-epreuve-brasier", "t2-epreuve-reflet", "t3-epreuve-kage"];
  const trials = ids.map(findMissionIndex).map((i) => MISSIONS[i]);
  for (let i = 1; i < trials.length; i++) {
    assert.ok(
      trials[i].enemy.hp > trials[i - 1].enemy.hp,
      "résistance croissante entre épreuves"
    );
    assert.ok(
      trials[i].rewards.fragments > trials[i - 1].rewards.fragments,
      "fragments croissants entre épreuves"
    );
  }
  const m10 = MISSIONS[findMissionIndex("m10-kage")];
  assert.ok(
    trials[0].rewards.fragments > m10.rewards.fragments,
    "la première épreuve surpasse le boss final en fragments"
  );
});
