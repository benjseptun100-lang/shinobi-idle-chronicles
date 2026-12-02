/**
 * Banc de calibration des missions : simule des combats réalistes (joueur
 * construit par le moteur lui-même : niveaux, ninjas, grades cohérents)
 * contre chaque mission, à plusieurs niveaux de joueur, et rapporte le
 * nombre de tours, les points de vie perdus et l'issue.
 *
 * Usage : node --experimental-strip-types scripts/calibrate-missions.mjs
 */

import { createDefaultState, gainExp, addRyo, setTeam, NINJAS, findNinja } from "../src/lib/game.ts";
import { computeStats, emptyEquipped, rankForLevel } from "../src/lib/rpg.ts";
import { MISSIONS, createCombat, resolveTurn, affinityMultiplier } from "../src/lib/combat.ts";
import { teamSynergy } from "../src/lib/ninja-progression.ts";

/** Générateur déterministe mulberry32. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Joueur réaliste au niveau donné : trois ninjas, grades croissants. */
function playerAt(level, equipped = false) {
  let p = createDefaultState(1_800_000_000_000);
  p = addRyo(p, 10_000_000);
  p = gainExp(p, 10_000_000).state;
  // Ajuste au niveau exact voulu (gainExp ne permet pas de descendre).
  p = { ...p, level, exp: 0 };
  const team = NINJAS.slice(0, 3).map((n) => n.id);
  p = { ...p, ninjas: team };
  const grades = {};
  for (const id of team) {
    grades[id] = Math.max(1, Math.min(5, 1 + Math.floor(level / 8)));
  }
  p = { ...p, ninjaGrades: grades, team };
  return { player: p, equipped };
}

/** Équipement de fin de partie (amélioré niveau 5) ou rien. */
function gearOf(profile) {
  if (!profile.equipped) return { equipped: emptyEquipped(), levels: {} };
  return {
    equipped: {
      arme: "katana-brume",
      artefact: "sceau-pierre",
      tenue: "armure-plaques",
      talisman: "talisman-kage",
    },
    levels: { "katana-brume": 5, "sceau-pierre": 5, "armure-plaques": 5, "talisman-kage": 5 },
  };
}

/** Mène un combat avec la politique du playthrough ; renvoie le rapport.
 * Le meneur est choisi parmi les trois ninjas pour la meilleure affinité
 * élémentaire contre l'ennemi (comme le ferait un vrai joueur). */
function fight(profile, mission, seed = 42) {
  const rng = mulberry32(seed);
  const player = profile.player;
  const gear = gearOf(profile);
  const candidates = player.team.map((id) => findNinja(id)).filter(Boolean);
  const leadNinja =
    candidates.sort(
      (a, b) =>
        affinityMultiplier(b.element, mission.enemy.element) -
        affinityMultiplier(a.element, mission.enemy.element)
    )[0] ?? null;
  const stats = computeStats(player, gear.equipped, gear.levels);
  const synergy = teamSynergy(player.team, NINJAS);
  let combat = createCombat({
    mission,
    playerLevel: player.level,
    stats,
    lead: leadNinja
      ? { name: leadNinja.name, element: leadNinja.element, jutsu: leadNinja.jutsu }
      : null,
    teamSize: player.team.length,
    synergy,
  });
  let turns = 0;
  while (combat.status === "active" && turns < 80) {
    turns++;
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

const LEVELS = [1, 5, 10, 15, 20, 25, 30, 34, 36, 38, 40];
console.log("Joueur : 3 ninjas, grades 1-5 selon niveau.");
console.log("Politique : jutsu si chakra, soin sous 35 % de PV, sinon attaque.");
console.log("Deux profils : nu (sans équipement) et équipé fin de partie (items niveau 5).");
console.log("");
for (const level of LEVELS) {
  const bare = playerAt(level, false);
  const geared = playerAt(level, true);
  console.log(
    `--- Niveau ${level} (rang ${rankForLevel(level).name}) ---`
  );
  for (const mission of MISSIONS) {
    if (mission.unlockLevel > level) continue;
    const delta = level - mission.unlockLevel;
    const rb = fight(bare, mission);
    const rg = fight(geared, mission);
    const fmt = (r) =>
      `${r.result === "victory" ? "victoire" : "DÉFAITE"} en ${String(r.turns).padStart(2)} tours, ${String(r.hpLostPct).padStart(2)} % PV perdus`;
    console.log(
      `  ${mission.rank} ${mission.id.padEnd(14)} (+${String(delta).padStart(2)} niv.) : nu → ${fmt(rb)} | équipé → ${fmt(rg)}`
    );
  }
  console.log("");
}
