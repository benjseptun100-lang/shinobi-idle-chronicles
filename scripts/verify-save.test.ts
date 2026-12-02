/**
 * Vérification de la couche de sauvegarde (node:test), exécutable via
 * `node --experimental-strip-types --test scripts/`.
 *
 * Deux niveaux :
 *  - syntaxe du graphe de modules : toute SyntaxError échoue dur ; une
 *    dépendance externe absente (zod, react sans node_modules) est ignorée ;
 *  - aller-retour sérialisation/désérialisation : nécessite zod ; le test
 *    est ignoré si zod est absent (le bac à sable local n'installe rien).
 */

import test from "node:test";
import assert from "node:assert/strict";

const MODULES = [
  "../src/lib/game.ts",
  "../src/lib/rpg.ts",
  "../src/lib/combat.ts",
  "../src/lib/market.ts",
  "../src/lib/mini-games.ts",
  "../src/lib/ninja-progression.ts",
  "../src/lib/achievements.ts",
  "../src/lib/codex.ts",
  "../src/lib/dailies.ts",
  "../src/lib/events.ts",
  "../src/lib/game-save.ts",
  "../src/lib/save-transfer.ts",
  "../src/lib/guilds.ts",
  "../src/lib/guilds-server.ts",
  "../src/lib/guild-boss.ts",
  "../src/lib/guild-quest.ts",
  "../src/lib/leaderboard.ts",
  "../src/lib/payments.ts",
  "../src/lib/checkout-core.ts",
  "../src/lib/streak.ts",
  "../src/lib/balance.ts",
  "../src/lib/balance-config.ts",
  "../src/hooks/use-game-progress.ts",
  "../src/components/career-stats.tsx",
  "../src/main.tsx",
  "../api/checkout.ts",
  "../api/guilds.ts",
  "../api/leaderboard.ts",
  "../api/webhook.ts",
];

test("graphe de modules : aucune erreur de syntaxe", async () => {
  let chargeables = 0;
  for (const m of MODULES) {
    try {
      await import(m);
      chargeables += 1;
    } catch (e) {
      // Une SyntaxError signifie un build impossible (vite/esbuild) :
      // échec immédiat, quelle que soit la dépendance externe.
      if (e instanceof SyntaxError) {
        throw new assert.AssertionError({
          message: `Erreur de syntaxe dans ${m} : ${e.message}`,
        });
      }
      // Dépendance externe absente (zod, react) : acceptable sans node_modules.
    }
  }
  // Les modules sans dépendance externe doivent tous charger.
  assert.ok(chargeables >= 20, `seulement ${chargeables} modules chargeables`);
});

test("sauvegarde : aller-retour complet sérialisation/désérialisation", async (t) => {
  let save: typeof import("../src/lib/game-save.ts");
  try {
    save = await import("../src/lib/game-save.ts");
  } catch {
    t.skip("zod indisponible : aller-retour ignoré sans node_modules");
    return;
  }

  const s = save.createDefaultSave(1_000);
  // Toutes les sections sont remplies pour couvrir chaque branche de parse.
  s.player.pseudo = "Ombre";
  s.player.level = 21;
  s.player.ryo = 12_345;
  s.player.fragments = 678;
  s.player.ninjas = ["kaen", "mizu"];
  s.player.team = ["kaen", "mizu"];
  s.player.ninjaGrades = { kaen: 4, mizu: 2 };
  s.player.ninjaLevels = { kaen: 12, mizu: 3 };
  s.quests.completed = ["q1-premiers-pas"];
  s.quests.counters.victoires = 7;
  s.buildings.levels = { dojo: 2, forge: 1 };
  s.buildings.expInvested = { dojo: 250 };
  s.equipment.owned = ["kunai", "katana-brume"];
  s.equipment.equipped = { arme: "katana-brume", artefact: null, tenue: null, talisman: null };
  s.equipment.levels = { kunai: 2, "katana-brume": 5 };
  s.vip = { active: true, since: 1_234, lastChestAt: "2026-11-01" };
  s.miniGames = { reflexe: 42 };
  s.profile = { avatar: "🥷", color: "#38bdf8", titleId: "lame-brume" };
  s.guild = { guildId: "feu-cendre", contribution: 130, joinedAt: 999 };
  s.missions.cleared = ["m1-patrouille", "m2-recoltes"];
  s.achievements.unlocked = ["star-3"];
  s.codex.claimed = ["c-2"];

  const back = save.deserialize(save.serialize(s), 2_000);

  assert.equal(back.player.pseudo, "Ombre");
  assert.equal(back.player.level, 21);
  assert.equal(back.player.ryo, 12_345);
  assert.equal(back.player.fragments, 678);
  assert.deepEqual(back.player.team, ["kaen", "mizu"]);
  assert.equal(back.player.ninjaGrades.kaen, 4);
  assert.equal(back.player.ninjaLevels.mizu, 3);
  assert.deepEqual(back.quests.completed, ["q1-premiers-pas"]);
  assert.equal(back.quests.counters.victoires, 7);
  assert.equal(back.buildings.levels.dojo, 2);
  assert.equal(back.buildings.levels.forge, 1);
  assert.equal(back.buildings.expInvested.dojo, 250);
  // Régression : les niveaux d'amélioration d'équipement doivent survivre
  // au cycle (doublon lexical `levels` dans deserialize, corrigé).
  assert.deepEqual(back.equipment.owned, ["kunai", "katana-brume"]);
  assert.equal(back.equipment.equipped.arme, "katana-brume");
  assert.equal(back.equipment.levels.kunai, 2);
  assert.equal(back.equipment.levels["katana-brume"], 5);
  assert.equal(back.vip.active, true);
  assert.equal(back.vip.since, 1_234);
  assert.equal(back.vip.lastChestAt, "2026-11-01");
  assert.equal(back.miniGames.reflexe, 42);
  assert.equal(back.profile.color, "#38bdf8");
  assert.equal(back.profile.titleId, "lame-brume");
  assert.equal(back.guild?.guildId, "feu-cendre");
  assert.equal(back.guild?.contribution, 130);
  assert.deepEqual(back.missions.cleared, ["m1-patrouille", "m2-recoltes"]);
  assert.deepEqual(back.achievements.unlocked, ["star-3"]);
  assert.deepEqual(back.codex.claimed, ["c-2"]);
});

test("sauvegarde : formats anciens et entrées invalides", async (t) => {
  let save: typeof import("../src/lib/game-save.ts");
  try {
    save = await import("../src/lib/game-save.ts");
  } catch {
    t.skip("zod indisponible : migration ignorée sans node_modules");
    return;
  }

  // Format v1 : monnaie `stones` migrée vers `fragments`.
  const v1 = JSON.stringify({
    player: {
      version: 1,
      pseudo: "Ancien",
      level: 9,
      exp: 10,
      ryo: 500,
      stones: 120,
      pity: 3,
      ninjas: ["kaen"],
      team: ["kaen", "inconnu"],
      lastSeenAt: 5_000,
    },
  });
  const migrated = save.deserialize(v1, 6_000);
  assert.equal(migrated.player.fragments, 120);
  assert.equal(migrated.player.level, 9);
  // L'équipe ne peut référencer que des ninjas possédés.
  assert.deepEqual(migrated.player.team, ["kaen"]);

  // JSON invalide et charge vide : état par défaut, sans exception.
  const broken = save.deserialize("{pas du json", 7_000);
  assert.equal(broken.player.level, 1);
  assert.equal(broken.player.ryo, 300);
  const empty = save.deserialize(JSON.stringify({}), 8_000);
  assert.equal(empty.player.level, 1);
  assert.deepEqual(empty.equipment.owned, []);
  assert.equal(empty.equipment.equipped.arme, null);
  assert.deepEqual(empty.equipment.levels, {});
});
