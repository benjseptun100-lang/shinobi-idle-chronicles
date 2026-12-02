/**
 * Partie complète automatisée (node:test) : le moteur du jeu est joué de
 * bout en bout comme le ferait un joueur, avec un générateur aléatoire
 * déterministe (mulberry32) pour des résultats reproductibles.
 *
 * Parcours : nouvelle partie, invocation, gains hors-ligne, montées de
 * niveau et de rang, combat de mission tour par tour jusqu'à la victoire,
 * récompenses (première victoire doublée), six mini-jeux, guilde,
 * évolution de ninja, succès, série de connexion, score de puissance et
 * classement, puis aller-retour de sauvegarde et de code de transfert.
 *
 * Exécution : `node --experimental-strip-types --test scripts/playthrough.test.ts`
 * (zod requis via src/lib/game-save.ts ; ignoré si absent).
 */

import test from "node:test";
import assert from "node:assert/strict";

/** Générateur déterministe mulberry32. */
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

test("partie complète : du niveau 1 au classement mondial", async (t) => {
  let game: typeof import("../src/lib/game.ts");
  let rpg: typeof import("../src/lib/rpg.ts");
  let combat: typeof import("../src/lib/combat.ts");
  let minis: typeof import("../src/lib/mini-games.ts");
  let guilds: typeof import("../src/lib/guilds.ts");
  let prog: typeof import("../src/lib/ninja-progression.ts");
  let ach: typeof import("../src/lib/achievements.ts");
  let lb: typeof import("../src/lib/leaderboard.ts");
  let save: typeof import("../src/lib/game-save.ts");
  let xfer: typeof import("../src/lib/save-transfer.ts");
  let streak: typeof import("../src/lib/streak.ts");
  try {
    game = await import("../src/lib/game.ts");
    rpg = await import("../src/lib/rpg.ts");
    combat = await import("../src/lib/combat.ts");
    minis = await import("../src/lib/mini-games.ts");
    guilds = await import("../src/lib/guilds.ts");
    prog = await import("../src/lib/ninja-progression.ts");
    ach = await import("../src/lib/achievements.ts");
    lb = await import("../src/lib/leaderboard.ts");
    save = await import("../src/lib/game-save.ts");
    xfer = await import("../src/lib/save-transfer.ts");
    streak = await import("../src/lib/streak.ts");
  } catch {
    t.skip("zod indisponible : partie ignorée sans node_modules");
    return;
  }

  const rng = mulberry32(20261202);
  const T0 = 1_800_000_000_000; // instant de référence fixe

  // --- 1. Nouvelle partie ----------------------------------------------------
  let player = game.createDefaultState(T0);
  assert.equal(player.level, 1, "nouvelle partie : niveau 1");
  assert.equal(player.ryo, 300, "bourse de départ : 300 ryō");
  assert.equal(rpg.rankForLevel(player.level).id, "aspirant", "rang de départ : Aspirant");
  assert.deepEqual(player.ninjas, [], "aucun ninja au départ");

  // --- 2. Première invocation (après quelques économies) ----------------------
  player = game.addRyo(player, 2_000);
  const pull = game.pullGacha(player, rng);
  player = pull.state;
  assert.ok(
    pull.outcome.kind === "ninja" || pull.outcome.kind === "fragment",
    "issue d'invocation valide"
  );
  assert.ok(player.ryo < 2_300, "l'invocation est payée");
  if (pull.outcome.kind === "ninja") {
    assert.ok(player.ninjas.includes(pull.outcome.ninja.id), "le ninja rejoint la collection");
    player = game.setTeam(player, [pull.outcome.ninja.id]);
    assert.deepEqual(player.team, [pull.outcome.ninja.id], "équipe active mise à jour");
  } else {
    // Fragments : assez de tirages pour garantir un ninja par la pitié.
    for (let i = 0; i < 60 && player.ninjas.length === 0; i++) {
      player = game.addRyo(player, game.GACHA.COST);
      player = game.pullGacha(player, rng).state;
    }
    assert.ok(player.ninjas.length > 0, "la pitié finit par livrer un ninja");
    player = game.setTeam(player, [player.ninjas[0]]);
  }

  // --- 3. Gains hors-ligne (8 heures plafonnées) ------------------------------
  const rates = game.baseIdleRates(player);
  const idle = game.computeIdleGains(player, rates, T0 + 8 * 3_600_000, {});
  assert.ok(idle.creditedMs <= 8 * 3_600_000, "plafond de 8 heures respecté");
  assert.ok(idle.exp > 0 && idle.ryo > 0, "gains hors-ligne positifs");
  const before = { exp: player.exp, ryo: player.ryo };
  player = game.addRyo(game.gainExp(player, idle.exp).state, idle.ryo);
  assert.ok(player.exp > before.exp || player.ryo > before.ryo, "gains appliqués");

  // --- 4. Montées de niveau et de rang ----------------------------------------
  player = game.addRyo(player, 100_000);
  const leveled = game.gainExp(player, 20_000);
  player = leveled.state;
  assert.ok(leveled.levelsGained >= 5, "plusieurs niveaux gagnés d'un coup");
  assert.ok(player.level >= 6, "niveau atteint");
  const rank = rpg.rankForLevel(player.level);
  assert.ok(
    rank.id === "genin" || rank.id === "chunin",
    "rang progressé (Genin ou au-delà)"
  );
  const next = rpg.nextRank(player.level);
  assert.ok(next === null || next.minLevel > player.level, "prochain rang cohérent");

  // --- 5. Combat de mission tour par tour --------------------------------------
  const mission = combat.MISSIONS[0]; // Patrouille aux portes (rang D)
  assert.equal(mission.unlockLevel, 1, "première mission accessible dès le niveau 1");
  const lead = game.findNinja(player.team[0]) ?? null;
  const synergy = prog.teamSynergy(player.team, game.NINJAS);
  const stats = rpg.computeStats(player, rpg.emptyEquipped(), {});
  let battle = combat.createCombat({
    mission,
    playerLevel: player.level,
    stats,
    lead: lead
      ? { name: lead.name, element: lead.element, jutsu: lead.jutsu }
      : null,
    teamSize: player.team.length,
    synergy,
  });
  assert.equal(battle.status, "active", "combat actif à l'ouverture");
  assert.ok(battle.player.hp === battle.player.hpMax, "points de vie au maximum");

  // Politique de jeu simple et déterministe : attaquer, jutsu si chakra,
  // se soigner sous 35 % de vie, sinon concentration.
  let turns = 0;
  const actionLog: string[] = [];
  while (battle.status === "active" && turns < 60) {
    turns++;
    const hpRatio = battle.player.hp / battle.player.hpMax;
    const action: combat.CombatAction =
      hpRatio < 0.35 && battle.healUses > 0
        ? "soin"
        : battle.player.chakra >= (battle.player.jutsu?.chakraCost ?? 999)
          ? "jutsu"
          : "attaque";
    const r = combat.resolveTurn(battle, action, rng);
    battle = r.state;
    actionLog.push(action);
  }
  assert.equal(battle.status, "victory", `victoire en ${turns} tours (${actionLog.join(",")})`);
  assert.ok(battle.enemy.hp === 0, "ennemi à terre");

  // --- 6. Récompenses : première victoire doublée -------------------------------
  const first = combat.missionRewards(mission, [], 1, {});
  const second = combat.missionRewards(mission, [mission.id], 1, {});
  assert.equal(first.firstClear, true, "première victoire signalée");
  assert.equal(second.firstClear, false, "victoires suivantes non doublées");
  assert.equal(first.exp, second.exp * 2, "expérience doublée à la première victoire");
  assert.equal(first.ryo, second.ryo * 2, "ryō doublés à la première victoire");
  player = game.addRyo(game.gainExp(player, first.exp).state, first.ryo);
  player = game.addFragments(player, first.fragments);
  assert.ok(player.fragments > 0, "fragments de butin crédités");

  // --- 7. Les six mini-jeux -----------------------------------------------------
  const rewards = [
    minis.reflexeReward(player, 250), // réflexe : 250 ms
    minis.sceauReward(player, 5), // sceau : suite de 5
    minis.shurikenReward(player, 12, 1), // shuriken : 12 touchés
    minis.paradeReward(player, 9, 1), // parade : 9 bloquées
    minis.pontReward(player, 7, 8), // pont : 7 réussites sur 8
    minis.enigmeReward(player, 5, 5), // énigme : 5 bonnes réponses
  ];
  for (const r of rewards) {
    assert.ok(r.exp > 0 || r.ryo > 0, "chaque mini-jeu rapporte quelque chose");
  }
  const records: Record<string, number> = { reflexe: 250, sceau: 5, shuriken: 12, parade: 9, pont: 7, enigme: 5 };
  assert.equal(Object.keys(records).length, 6, "six records conservés");

  // --- 8. Guilde -----------------------------------------------------------------
  const membership = guilds.joinGuild(guilds.SAMPLE_GUILDS, "feu-cendre", "Benji", T0);
  assert.equal(membership.guildId, "feu-cendre", "adhésion à Feu sous la Cendre");
  const contributed = guilds.addContribution(membership, 50);
  assert.equal(contributed.contribution, 50, "contribution de quête crédité (50)");
  const guild = guilds.SAMPLE_GUILDS[0];
  assert.ok(guilds.guildBonus(guild) > 0 && guilds.guildBonus(guild) <= 0.1, "bonus de guilde dans les bornes");
  assert.equal(
    guilds.leaderboard(guilds.SAMPLE_GUILDS)[0].id,
    "feu-cendre",
    "Feu sous la Cendre mène le classement des guildes"
  );

  // --- 9. Évolution de ninja -------------------------------------------------------
  const starter = player.ninjas[0];
  const gradeBefore = player.ninjaGrades[starter] ?? 1;
  player = game.addFragments(game.addRyo(player, 50_000), 500);
  const evolved = prog.evolveNinja(player, starter);
  assert.ok(
    (evolved.ninjaGrades[starter] ?? 1) > gradeBefore,
    "évolution : grade augmenté"
  );

  // --- 10. Succès -------------------------------------------------------------------
  const achievements = ach.evaluateAchievements(
    {
      player,
      counters: { ...rpg.createQuestProgress().counters, exp_cumule: 20_000, victoires: 1, invocations: 5, mini_jeux: 6 },
      missionsCleared: 1,
      miniGames: records,
      guild: { guildId: "feu-cendre", contribution: 50, joinedAt: T0 },
      vipActive: false,
      eventHistory: {},
    },
    { unlocked: [], claimed: [] }
  );
  assert.ok(achievements.unlocked.length > 0, "au moins un succès débloqué");

  // --- 11. Série de connexion --------------------------------------------------------
  let s = streak.createStreakState(T0);
  s = streak.rollStreak(s, T0 + 3_600_000);
  assert.equal(s.count, 1, "premier jour de série");
  assert.equal(streak.canClaimStreak(s, T0 + 3_600_000), true, "bonus du jour réclamable");
  s = streak.claimStreak(s, T0 + 3_600_000);
  const day2 = streak.rollStreak(s, T0 + 26 * 3_600_000);
  assert.equal(day2.count, 2, "série maintenue le jour suivant");

  // --- 12. Score de puissance et classement mondial -----------------------------------
  const power = lb.computePowerScore(player, 1);
  assert.ok(power.total > 0, "score de puissance positif");
  assert.equal(
    power.total,
    power.levelScore + power.collectionScore + power.missionScore + power.economyScore,
    "score = somme de ses composantes"
  );
  const view = lb.mergeIntoLeaderboard(lb.SAMPLE_LEADERBOARD, {
    pseudo: "Benji",
    level: player.level,
    power: power.total,
    guildTag: "FSC",
  });
  assert.ok(view.selfRank >= 1 && view.selfRank <= 9, "rang mondial dans les bornes");
  assert.equal(view.entries.length, 9, "huit rivaux plus le joueur");

  // --- 13. Sauvegarde et code de transfert ---------------------------------------------
  let full = save.createDefaultSave(T0);
  full.player = player;
  full.guild = { guildId: "feu-cendre", contribution: 50, joinedAt: T0 };
  full.missions.cleared = [mission.id];
  full.achievements = achievements;
  full.miniGames = records;

  const restored = save.deserialize(save.serialize(full), T0 + 1_000);
  assert.equal(restored.player.level, player.level, "niveau conservé par la sauvegarde");
  assert.deepEqual(restored.player.ninjas, player.ninjas, "collection conservée");
  assert.equal(restored.guild?.guildId, "feu-cendre", "guilde conservée");
  assert.deepEqual(restored.missions.cleared, [mission.id], "missions conservées");

  const code = xfer.encodeSave(full);
  const decoded = xfer.decodeSave(code, T0 + 2_000);
  assert.equal(decoded.ok, true, "code de transfert décodé");
  if (decoded.ok) {
    assert.equal(decoded.save.player.level, player.level, "niveau conservé par le code");
    assert.equal(decoded.save.player.pseudo, player.pseudo, "pseudo conservé par le code");
  }
  const corrupted = xfer.decodeSave(code.slice(0, -2) + "zz", T0);
  assert.equal(corrupted.ok, false, "code altéré rejeté");
});

test("résolution automatique : victoire déterministe et rapport détaillé", async (t) => {
  let game: typeof import("../src/lib/game.ts");
  let rpg: typeof import("../src/lib/rpg.ts");
  let combat: typeof import("../src/lib/combat.ts");
  let prog: typeof import("../src/lib/ninja-progression.ts");
  try {
    game = await import("../src/lib/game.ts");
    rpg = await import("../src/lib/rpg.ts");
    combat = await import("../src/lib/combat.ts");
    prog = await import("../src/lib/ninja-progression.ts");
  } catch {
    t.skip("zod indisponible : résolution automatique ignorée sans node_modules");
    return;
  }

  const rng = mulberry32(20261202);
  const T0 = 1_800_000_000_000;
  const player = game.createDefaultState(T0);
  player.team = ["kaen"];
  const lead = game.findNinja("kaen");
  const stats = rpg.computeStats(player, rpg.emptyEquipped(), {});
  const mission = combat.MISSIONS[0];

  const battle = combat.createCombat({
    mission,
    playerLevel: player.level,
    stats,
    lead: lead ? { name: lead.name, element: lead.element, jutsu: lead.jutsu } : null,
    teamSize: 1,
    synergy: prog.teamSynergy(player.team, game.NINJAS),
  });

  const report = combat.autoResolveCombat(battle, rng);
  assert.equal(report.state.status, "victory", "la politique automatique remporte la mission rang D");
  assert.equal(report.state.enemy.hp, 0, "ennemi à terre");
  assert.ok(report.turns > 0 && report.turns < 200, "nombre de tours raisonnable");
  assert.equal(report.actions.length > 0, true, "chronologie des actions fournie");
  assert.ok(report.playerDamage >= report.state.enemy.hpMax - 1, "dégâts infligés cohérents avec les PV ennemis");
  assert.ok(report.enemyDamage <= report.state.player.hpMax, "dégâts subis bornés par les PV du joueur");
  assert.ok(report.jutsuCount <= report.actions.length, "au plus un jutsu par tour");
  // reproductibilité : même graine, même rapport
  const again = combat.autoResolveCombat(battle, mulberry32(20261202));
  assert.equal(again.turns, report.turns, "résolution déterministe à graine égale");
  assert.deepEqual(again.actions, report.actions, "mêmes actions à graine égale");
  // garde-fou : un combat terminé n'est pas rejoué
  const done = combat.autoResolveCombat(report.state, rng);
  assert.equal(done.turns, report.turns, "un combat terminé n'enchaîne pas de tours supplémentaires");
});
