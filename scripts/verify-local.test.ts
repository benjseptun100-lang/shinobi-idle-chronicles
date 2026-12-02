/**
 * Vérification locale (node:test) : exécutable sans dépendances via
 * `node --experimental-strip-types --test scripts/`.
 * Se limite aux modules purs (game.ts, rpg.ts) : aucune dépendance externe.
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  GACHA,
  NINJAS,
  addFragments,
  addRyo,
  baseIdleRates,
  computeChakraRegen,
  computeDamage,
  computeIdleGains,
  createDefaultState,
  expForLevel,
  featuredSSR,
  gainExp,
  migrateState,
  multiPullCost,
  pullGacha,
  pullMultiGacha,
  setTeam,
} from "../src/lib/game.ts";
import {
  BUILDINGS,
  MAX_ITEM_LEVEL,
  NPC_QUESTS,
  buildingObjective,
  claimQuest,
  computeBuildingEffects,
  computeStats,
  createQuestProgress,
  findBuilding,
  findQuest,
  isQuestComplete,
  questAvailability,
  questRewardPreview,
  rankForLevel,
  recordQuestEvent,
  setProgress,
  startQuest,
} from "../src/lib/rpg.ts";
import {
  DISMANTLE_FRAGMENTS,
  buyItem,
  dismantleFragments,
  dismantleItem,
  enhanceCost,
  enhanceItem,
  equipItem,
  sellItem,
  shopStock,
  unequipSlot,
  type OwnedEquipment,
} from "../src/lib/market.ts";
import {
  activateVip,
  openVipChest,
  vipChestAvailable,
  vipChestContents,
} from "../src/lib/payments.ts";
import {
  ENIGME_POOL,
  ENIGME_ROUNDS,
  MINI_GAMES,
  PONT_ROUNDS,
  enigmeReward,
  miniGameReward,
  paradeReward,
  pontReward,
  reflexeReward,
  sceauReward,
  shurikenReward,
  updateBestScore,
} from "../src/lib/mini-games.ts";
import {
  billingDescription,
  buildSession,
  validateCheckoutRequest,
  validateWebhook,
  vipActionForEvent,
} from "../src/lib/checkout-core.ts";
import {
  CONTRIBUTION_PER_QUEST,
  SAMPLE_GUILDS,
  addContribution,
  guildBonus,
  guildTotalContribution,
  joinGuild,
  leaderboard,
  memberRank,
} from "../src/lib/guilds.ts";
import {
  AFFINITY_ADVANTAGE,
  AFFINITY_DISADVANTAGE,
  MISSIONS,
  RANK_INFO,
  affinityMultiplier,
  createCombat,
  findMission,
  missionRewards,
  resolveTurn,
} from "../src/lib/combat.ts";
import {
  AFFINITY_PER_EVOLUTION,
  AFFINITY_PER_MISSION,
  AFFINITY_RANKS,
  MAX_AWAKENINGS,
  MAX_GRADE,
  MAX_NINJA_LEVEL,
  addAffinityPoints,
  affinityBonus,
  affinityRankFor,
  awakenMultiplier,
  awakeningCost,
  awakenNinja,
  canAwaken,
  canEvolve,
  effectiveNinja,
  evolutionCost,
  evolveNinja,
  expForNinjaLevel,
  gainNinjaExp,
  gradeMultiplier,
  levelMultiplier,
  TALENTS,
  TRAINING_NINJA_EXP_PER_SESSION,
  dojoTrainingCost,
  nextAffinityRank,
  ninjaExpOf,
  ninjaLevelOf,
  statBreakdown,
  talentBonusOf,
  talentsOf,
  teamSynergy,
  trainTeamNinjas,
  unlockTalent,
} from "../src/lib/ninja-progression.ts";
import {
  DAILY_POOL,
  claimDaily,
  createDailiesState,
  dailyProgress,
  dailyQuestsFor,
  dateKeyOf,
  rollDailies,
} from "../src/lib/dailies.ts";
import {
  ACHIEVEMENTS,
  claimAchievement,
  createAchievementsState,
  evaluateAchievements,
} from "../src/lib/achievements.ts";
import {
  GUILD_QUEST_POOL,
  claimGuildQuest,
  createGuildQuestState,
  guildQuestFor,
  guildQuestProgress,
  rollGuildQuest,
  weekKeyOf,
} from "../src/lib/guild-quest.ts";
import {
  GUILD_BOSS_POOL,
  bossDamagePerVictory,
  claimGuildBoss,
  createGuildBossState,
  damageGuildBoss,
  guildBossFor,
  rollGuildBoss,
} from "../src/lib/guild-boss.ts";
import {
  STREAK_REWARDS,
  canClaimStreak,
  claimStreak,
  createStreakState,
  rollStreak,
  streakRewardFor,
} from "../src/lib/streak.ts";
import {
  EVENT_POOL,
  eventEndsAt,
  eventExpMultiplier,
  eventFor,
  eventFragmentsMultiplier,
  eventRyoMultiplier,
  eventSsrBonus,
  msUntilEventEnd,
} from "../src/lib/events.ts";
import {
  CODEX_MILESTONES,
  claimCodex,
  codexStatus,
  createCodexState,
} from "../src/lib/codex.ts";
import {
  SEASON_LAUNCH,
  SEASON_LENGTH_MS,
  SEASON_LEVELS,
  SEASON_TRACK,
  canClaimSeasonLevel,
  claimSeasonLevel,
  createSeasonState,
  rollSeason,
  seasonEndsAt,
  seasonKeyOf,
  seasonLevelOf,
  seasonProgressOf,
  seasonXp,
  seasonXpForLevel,
} from "../src/lib/season.ts";
import {
  POWER_TIERS,
  SAMPLE_LEADERBOARD,
  computePowerScore,
  mergeIntoLeaderboard,
  powerTier,
  toDomainEntries,
  validateLeaderboardDto,
} from "../src/lib/leaderboard.ts";
import {
  EQUIPMENT,
  SLOTS,
  TITLES,
  availableTitles,
  titleUnlocked,
  unlockedTitles,
  type TitleContext,
} from "../src/lib/rpg.ts";
import {
  balanceReport,
  contentCompletion,
  cumulativeExpForLevel,
  expectedPullsForSSR,
  pullsPerFragmentSR,
} from "../src/lib/balance.ts";
import {
  guildSummary,
  mergeContributions,
  reconcileMembership,
  serverContributionOf,
  toDomainGuild,
  validateServerGuild,
} from "../src/lib/guilds-server.ts";
import {
  checkedPreset,
  presetConfig,
  validateGachaConfig,
} from "../src/lib/balance-config.ts";

const NEVER = () => 0;

// --- game.ts ----------------------------------------------------------------

test("progression : montée de niveau simple et en cascade", () => {
  const s = createDefaultState(0);
  const r1 = gainExp(s, expForLevel(1) + 5);
  assert.equal(r1.levelsGained, 1);
  assert.equal(r1.state.level, 2);
  assert.equal(r1.state.exp, 5);
  const r2 = gainExp(s, expForLevel(1) + expForLevel(2) + 3);
  assert.equal(r2.state.level, 3);
  assert.equal(r2.state.exp, 3);
});

test("ryo : jamais négatif", () => {
  const s = addRyo(createDefaultState(0), -10_000);
  assert.equal(s.ryo, 0);
});

test("gacha : pitié SSR garantie", () => {
  const s = { ...createDefaultState(0), ryo: 1_000_000, pity: GACHA.PITY_LIMIT - 1 };
  const r = pullGacha(s, NEVER);
  assert.equal(r.outcome.kind, "ninja");
  if (r.outcome.kind === "ninja") assert.equal(r.outcome.ninja.rarity, "SSR");
  assert.equal(r.state.pity, 0);
});

test("gacha : refus sans ryō", () => {
  const s = { ...createDefaultState(0), ryo: GACHA.COST - 1 };
  assert.throws(() => pullGacha(s, NEVER));
});

test("gacha : fragments puis SR garanti", () => {
  const s = { ...createDefaultState(0), ryo: 1_000_000, fragments: GACHA.FRAGMENTS_PER_PULL - GACHA.FRAGMENTS_PER_MISS };
  const r = pullGacha(s, () => 0.999);
  assert.equal(r.outcome.kind, "ninja");
  if (r.outcome.kind === "ninja") assert.equal(r.outcome.ninja.rarity, "SR");
  assert.ok(r.state.fragments < GACHA.FRAGMENTS_PER_PULL);
});

test("combat : jutsu si chakra suffisant, sinon attaque simple", () => {
  const j = computeDamage({ atk: 100, hp: 1, chakra: 100, chakraMax: 100 }, { multiplier: 2, chakraCost: 40 }, NEVER);
  assert.equal(j.damage, 180);
  const p = computeDamage({ atk: 100, hp: 1, chakra: 10, chakraMax: 100 }, { multiplier: 2, chakraCost: 40 }, NEVER);
  assert.equal(p.jutsuUsed, false);
  assert.equal(p.damage, 90);
});

test("chakra : régénération 5 %/min", () => {
  assert.equal(computeChakraRegen(200, 60_000), 10);
});

test("idle : plafond de 8 heures", () => {
  const s = { ...createDefaultState(0), lastSeenAt: 0 };
  const rates = baseIdleRates(s);
  const g = computeIdleGains(s, rates, 100 * 3_600_000);
  assert.equal(g.creditedMs, 8 * 3_600_000);
  assert.equal(g.exp, Math.floor(rates.expPerHour * 8));
});

test("migration : v1 stones -> v2 fragments, équipe purgée", () => {
  const s = migrateState({ version: 1, stones: 42, level: 3, ninjas: ["kaen"], team: ["kaen", "raiden"] }, 2000);
  assert.equal(s.fragments, 42);
  assert.deepEqual(s.team, ["kaen"]);
  assert.equal(migrateState("invalide", 1000).level, 1);
});

// --- rpg.ts -----------------------------------------------------------------

test("rangs : correspondance niveau/rang", () => {
  assert.equal(rankForLevel(1).id, "aspirant");
  assert.equal(rankForLevel(5).id, "genin");
  assert.equal(rankForLevel(40).id, "kage");
});

test("stats : bonus d'équipement appliqués", () => {
  const base = computeStats(createDefaultState(0), { arme: null, artefact: null });
  const eq = computeStats(createDefaultState(0), { arme: "kunai", artefact: "collier-onde" });
  assert.equal(eq.force, base.force + 6);
  assert.equal(eq.chakra, base.chakra + 25);
});

test("village : 6 bâtiments, objectifs cohérents", () => {
  assert.equal(BUILDINGS.length, 6);
  const dojo = findBuilding("dojo");
  const o1 = buildingObjective(dojo, 0, 0);
  assert.equal(o1.targetLevel, 1);
  assert.equal(o1.cost, 250);
  assert.equal(o1.expObjective, 200);
  const o2 = buildingObjective(dojo, 1, 150);
  assert.equal(o2.cost, 700);
  assert.equal(o2.expObjective, 600);
  assert.equal(buildingObjective(dojo, dojo.levels.length - 1, 0).targetLevel, null);
});

test("village : effets agrégés des bâtiments", () => {
  const fx = computeBuildingEffects({ dojo: 2, echoppe: 1, bibliotheque: 1 });
  assert.ok(Math.abs(fx.idleExpMultiplier - 1.2) < 1e-9);
  assert.ok(Math.abs(fx.idleRyoMultiplier - 1.08) < 1e-9);
  assert.ok(Math.abs(fx.chakraRegenMultiplier - 1.15) < 1e-9);
});

test("quêtes : verrous par niveau et prérequis", () => {
  const player = createDefaultState(0);
  const quests = createQuestProgress();
  assert.equal(questAvailability(findQuest("q1-premiers-pas"), player, quests).status, "available");
  assert.deepEqual(questAvailability(findQuest("q3-tableau"), player, quests), { status: "locked", reason: "niveau" });
  const mid = { ...player, level: 12 };
  assert.deepEqual(questAvailability(findQuest("q6-lame-brume"), mid, quests), { status: "locked", reason: "prerequis" });
});

test("quêtes : cycle complet d'une quête", () => {
  const q = findQuest("q1-premiers-pas");
  let quests = createQuestProgress();
  quests = startQuest(q, quests);
  assert.equal(questAvailability(q, createDefaultState(0), quests).status, "active");
  const s1 = recordQuestEvent(quests, "exp_cumule", 100);
  assert.equal(isQuestComplete(q, s1.quests), false);
  const s2 = recordQuestEvent(s1.quests, "exp_cumule", 60);
  assert.deepEqual(s2.newlyComplete, [q.id]);
  const reward = claimQuest(q, s2.quests, 1.2);
  assert.equal(reward.exp, Math.floor(q.rewards.exp * 1.2));
  assert.ok(reward.quests.completed.includes(q.id));
  assert.throws(() => claimQuest(q, reward.quests));
});

test("quêtes : niveaux de déverrouillage croissants", () => {
  const levels = NPC_QUESTS.map((q) => q.unlockLevel);
  assert.deepEqual(levels, [...levels].sort((a, b) => a - b));
});

test("quêtes avancées q11-q14 : chaînage niv. 24-30, fragments et objets en récompense", () => {
  assert.equal(NPC_QUESTS.length, 14);
  const q11 = findQuest("q11-ligue-ombres");
  const q12 = findQuest("q12-forge-legendes");
  const q13 = findQuest("q13-duel-anbu");
  const q14 = findQuest("q14-voie-kage");
  assert.equal(q11.unlockLevel, 24);
  assert.equal(q11.requires, "q10-serment-kage");
  assert.equal(q12.unlockLevel, 26);
  assert.equal(q12.requires, "q11-ligue-ombres");
  assert.equal(q13.unlockLevel, 28);
  assert.equal(q14.unlockLevel, 30);
  assert.equal(q14.requires, "q13-duel-anbu");
  assert.equal(q14.rewards.fragments, 200);
  assert.equal(q14.rewards.itemId, "talisman-kage");

  // réclamation : les fragments suivent le multiplicateur de récompense
  const quests = {
    ...createQuestProgress(),
    active: { "q14-voie-kage": 12 },
    counters: { exp_cumule: 0, victoires: 0, invocations: 0, mini_jeux: 12 },
  };
  const r = claimQuest(q14, quests, 1);
  assert.equal(r.fragments, 200);
  assert.equal(r.itemId, "talisman-kage");
  assert.ok(r.quests.completed.includes("q14-voie-kage"));
  const r2 = claimQuest(q14, quests, 1.2);
  assert.equal(r2.fragments, 240);
  assert.equal(r2.exp, 12_000);
  assert.equal(questRewardPreview(q11, 1).fragments, 60);
  assert.equal(questRewardPreview(findQuest("q10-serment-kage"), 1).fragments, 0);
});

// --- market.ts --------------------------------------------------------------

test("échoppe : le stock exclut les articles VIP", () => {
  const stock = shopStock();
  assert.ok(!stock.some((e) => e.id === "miroir-anciens"));
  assert.ok(stock.length >= 4);
});

test("échoppe : achat, équipement automatique, refus double", () => {
  const rich = { ...createDefaultState(0), ryo: 10_000 };
  const empty = {
    owned: [] as string[],
    equipped: { arme: null as string | null, artefact: null as string | null, tenue: null as string | null, talisman: null as string | null },
    levels: {} as Record<string, number>,
  };
  const r1 = buyItem(rich, empty, "kunai");
  assert.equal(r1.player.ryo, 10_000 - 120);
  assert.equal(r1.equipment.equipped.arme, "kunai");
  assert.throws(() => buyItem(rich, r1.equipment, "kunai"));
  const poor = { ...createDefaultState(0), ryo: 10 };
  assert.throws(() => buyItem(poor, empty, "kunai"));
});

test("échoppe : vente à 50 %, article équipé interdit", () => {
  const rich = { ...createDefaultState(0), ryo: 10_000 };
  const empty = {
    owned: [] as string[],
    equipped: { arme: null as string | null, artefact: null as string | null, tenue: null as string | null, talisman: null as string | null },
    levels: {} as Record<string, number>,
  };
  const r1 = buyItem(rich, empty, "kunai");
  assert.throws(() => sellItem(r1.player, r1.equipment, "kunai"));
  const unequipped = unequipSlot(r1.equipment, "arme");
  const sale = sellItem(r1.player, unequipped, "kunai");
  assert.equal(sale.gained, 60);
  assert.deepEqual(sale.equipment.owned, []);
});

// --- payments.ts : coffre VIP ------------------------------------------------

test("VIP : coffre de 1 000 pièces, une fois par mois", () => {
  assert.equal(vipChestContents().marketCoins, 1000);
  const vip = activateVip({ active: false, since: null, lastChestAt: null });
  assert.ok(vipChestAvailable(vip, new Date("2026-11-05T10:00:00Z")));
  const opened = openVipChest(vip, new Date("2026-11-05T10:00:00Z"));
  assert.ok(!vipChestAvailable(opened, new Date("2026-11-25T10:00:00Z")));
  assert.ok(vipChestAvailable(opened, new Date("2026-12-01T00:00:00Z")));
  assert.ok(!vipChestAvailable({ active: false, since: null, lastChestAt: null }));
});

// --- mini-games.ts ------------------------------------------------------------

test("mini-jeux : récompenses de base", () => {
  const player = createDefaultState(0);
  const fast = reflexeReward(player, 120);
  assert.ok(fast.success);
  assert.ok(fast.ryo > reflexeReward(player, 380).ryo);
  assert.equal(sceauReward(player, 2).exp, 0);
  assert.ok(sceauReward(player, 4).success);
  assert.ok(shurikenReward(player, 10, 0).exp > shurikenReward(player, 10, 3).exp);
  assert.ok(paradeReward(player, 8, 2).success);
  assert.equal(paradeReward(player, 2, 5).exp, 0);
});

test("mini-jeux : records (plus bas pour le Réflexe)", () => {
  const r1 = updateBestScore({}, "reflexe", 300);
  assert.ok(r1.isRecord);
  const r2 = updateBestScore(r1.best, "reflexe", 250);
  assert.ok(r2.isRecord);
  assert.equal(r2.best.reflexe, 250);
  const r3 = updateBestScore(r2.best, "reflexe", 320);
  assert.ok(!r3.isRecord);
  const s1 = updateBestScore({}, "shuriken", 10);
  const s2 = updateBestScore(s1.best, "shuriken", 15);
  assert.ok(s2.isRecord);
  assert.equal(s2.best.shuriken, 15);
});

// --- checkout-core.ts : tunnel VIP --------------------------------------------

test("tunnel VIP : validation des requêtes et sessions", () => {
  const good = { plan: "vip-monthly", successUrl: "/?vip=success", cancelUrl: "/?vip=cancel" };
  assert.ok(validateCheckoutRequest(good).ok);
  assert.ok(!validateCheckoutRequest({ ...good, plan: "premium" }).ok);
  assert.ok(!validateCheckoutRequest({ ...good, successUrl: "javascript:alert(1)" }).ok);
  assert.ok(!validateCheckoutRequest(null).ok);
  const v = validateCheckoutRequest(good);
  if (v.ok) {
    const s = buildSession(v.request, { demo: true, rng: () => 0 });
    assert.equal(s.sessionId, "cs_" + "0".repeat(24));
    assert.ok(s.url.includes("session="));
  }
  assert.ok(billingDescription().includes("6,99 €/mois"));
});

test("tunnel VIP : webhook et actions", () => {
  assert.ok(validateWebhook({ sessionId: "cs_abc", event: "subscription.created" }).ok);
  assert.ok(!validateWebhook({ sessionId: "cs_abc", event: "refund" }).ok);
  assert.ok(!validateWebhook({ sessionId: "xyz", event: "subscription.created" }).ok);
  assert.equal(vipActionForEvent("subscription.created"), "activate");
  assert.equal(vipActionForEvent("subscription.renewed"), "activate");
  assert.equal(vipActionForEvent("subscription.canceled"), "cancel");
});

// --- guildes et équilibrage ----------------------------------------------------

test("guildes : adhésion, contributions, bonus, classement", () => {
  const m = joinGuild(SAMPLE_GUILDS, "sept-eclairs", "Benji", 1000);
  assert.deepEqual(m, { guildId: "sept-eclairs", contribution: 0, joinedAt: 1000 });
  const m2 = addContribution(m, CONTRIBUTION_PER_QUEST);
  assert.equal(m2.contribution, CONTRIBUTION_PER_QUEST);
  assert.throws(() => joinGuild(SAMPLE_GUILDS, "inconnue", "Benji"));
  assert.ok(Math.abs(guildBonus(SAMPLE_GUILDS[0]) - 0.03) < 1e-9);
  const ranked = leaderboard(SAMPLE_GUILDS);
  assert.equal(ranked[0].id, "feu-cendre");
  assert.ok(guildTotalContribution(ranked[0]) >= guildTotalContribution(ranked[1]));
  assert.equal(memberRank(SAMPLE_GUILDS[1], "Suzume"), 0);
});

test("équibrage : espérance SSR et rapport sans incohérence", () => {
  const e = expectedPullsForSSR();
  assert.ok(e > 20 && e <= 60);
  assert.equal(pullsPerFragmentSR(), 10);
  assert.equal(cumulativeExpForLevel(2), 60);
  const report = balanceReport();
  assert.deepEqual(report.warnings, []);
  assert.equal(report.questCount, NPC_QUESTS.length);
  const fresh = createDefaultState(0);
  assert.equal(contentCompletion(fresh), 0);
  const collector = { ...fresh, ninjas: NINJAS.map((n) => n.id) };
  assert.equal(contentCompletion(collector), 1);
});

// --- guilds-server.ts : réconciliation locale/serveur --------------------------

test("guildes serveur : réconciliation et vues", () => {
  const dto = {
    id: "feu-cendre",
    name: "Feu sous la Cendre",
    tag: "FSC",
    motto: "Silence, puis l'orage.",
    members: [
      { pseudo: "Kaen", level: 34, contribution: 4200 },
      { pseudo: "Benji", level: 12, contribution: 500 },
    ],
  };
  assert.ok(validateServerGuild(dto).ok);
  assert.ok(!validateServerGuild(null).ok);
  const guild = toDomainGuild(dto);
  const local = { guildId: "feu-cendre", contribution: 800, joinedAt: 1 };
  const r = reconcileMembership(local, guild, serverContributionOf(guild, "Benji"));
  assert.equal(r.membership?.contribution, 800);
  assert.equal(r.pendingContribution, 300);
  const ahead = reconcileMembership(local, guild, 2000);
  assert.equal(ahead.pendingContribution, 0);
  const orphan = reconcileMembership(local, null, null);
  assert.deepEqual(orphan.membership, local);
  const summary = guildSummary(guild, "Benji");
  assert.equal(summary.totalContribution, 4700);
  assert.equal(summary.playerContribution, 500);
  assert.equal(mergeContributions([100, 250, 50]), 250);
});

// --- balance-config.ts : préréglages de gacha -----------------------------------

test("équilibrage : préréglages valides et détection d'incohérences", () => {
  for (const name of ["standard", "genereux", "difficile"] as const) {
    const config = presetConfig(name);
    assert.deepEqual(validateGachaConfig(config), []);
    assert.ok(checkedPreset(name).cost > 0);
  }
  assert.equal(presetConfig("standard").ssrRate, GACHA.SSR_RATE);
  const broken = {
    ssrRate: 0.9,
    srRate: 0.5,
    cost: 0,
    pityLimit: 1,
    fragmentsPerPull: 10,
    fragmentsPerMiss: 20,
  };
  assert.ok(validateGachaConfig(broken).length >= 4);
});


// --- game.ts : catalogue étendu et invocation multiple -------------------------

test("catalogue : 16 ninjas, ids uniques, équilibrage par rareté", () => {
  assert.equal(NINJAS.length, 16);
  assert.equal(new Set(NINJAS.map((n) => n.id)).size, 16);
  const ssr = NINJAS.filter((n) => n.rarity === "SSR");
  const sr = NINJAS.filter((n) => n.rarity === "SR");
  assert.equal(ssr.length, 7);
  assert.equal(sr.length, 9);
  for (const n of ssr) {
    assert.ok(n.atk >= 145 && n.atk <= 170, `ATQ SSR hors bornes : ${n.id}`);
    assert.ok(n.hp >= 540 && n.hp <= 680, `PV SSR hors bornes : ${n.id}`);
  }
  for (const n of sr) {
    assert.ok(n.atk >= 90 && n.atk <= 120, `ATQ SR hors bornes : ${n.id}`);
    assert.ok(n.hp >= 460 && n.hp <= 720, `PV SR hors bornes : ${n.id}`);
  }
  for (const n of NINJAS) {
    assert.ok(n.jutsu.multiplier >= 2 && n.jutsu.multiplier <= 2.9);
    assert.ok(n.jutsu.chakraCost > 0 && n.jutsu.chakraCost <= n.chakraMax);
  }
});

test("invocation x10 : remise appliquée, au moins un ninja garanti", () => {
  assert.equal(multiPullCost(), 4500);
  const state = { ...createDefaultState(0), ryo: 10_000 };
  // rng constant à 0,99 : aucun tirage direct ne réussit ; les fragments
  // atteignent 100 au dixième tirage et offrent un SR garanti.
  const r = pullMultiGacha(state, 10, () => 0.99);
  assert.equal(r.state.ryo, 10_000 - 4500);
  assert.equal(r.outcomes.length, 10);
  assert.ok(r.outcomes.some((o) => o.kind === "ninja"), "SR garanti attendu");
  if (r.outcomes[9].kind === "ninja") {
    assert.equal(r.outcomes[9].ninja.rarity, "SR");
  }
  assert.equal(r.state.fragments, 0);
  assert.equal(r.state.pity, 10);
  // Garantie bonus : un rng qui ne produit strictement rien déclenche le SR bonus.
  const withSpentFragments = { ...state, fragments: 90 };
  const r2 = pullMultiGacha(withSpentFragments, 10, () => 0.99);
  // fragments 90 + 10 par tirage : le premier tirage offre déjà le SR par fragments.
  assert.ok(r2.outcomes.some((o) => o.kind === "ninja"));
  assert.throws(() => pullMultiGacha(createDefaultState(0), 10, () => 0.99));
});

test("fragments : ajout non négatif", () => {
  const s = createDefaultState(0);
  assert.equal(addFragments(s, 40).fragments, 40);
  assert.equal(addFragments(addFragments(s, 40), 30).fragments, 70);
  assert.equal(addFragments(s, -10).fragments, 0);
});

// --- combat.ts : affinités, missions, tours, récompenses -----------------------

test("affinités élémentaires : feu > vent > terre > foudre > eau > feu", () => {
  assert.equal(affinityMultiplier("feu", "vent"), AFFINITY_ADVANTAGE);
  assert.equal(affinityMultiplier("vent", "feu"), AFFINITY_DISADVANTAGE);
  assert.equal(affinityMultiplier("eau", "feu"), AFFINITY_ADVANTAGE);
  assert.equal(affinityMultiplier("foudre", "eau"), AFFINITY_ADVANTAGE);
  assert.equal(affinityMultiplier("terre", "foudre"), AFFINITY_ADVANTAGE);
  assert.equal(affinityMultiplier("vent", "terre"), AFFINITY_ADVANTAGE);
  assert.equal(affinityMultiplier("feu", "feu"), 1);
  assert.equal(affinityMultiplier(null, "feu"), 1);
  assert.equal(affinityMultiplier("feu", null), 1);
});

test("missions : 10 missions rang D à S, déverrouillage et gains croissants", () => {
  assert.equal(MISSIONS.length, 10);
  const levels = MISSIONS.map((m) => m.unlockLevel);
  for (let i = 1; i < levels.length; i++) {
    assert.ok(levels[i] > levels[i - 1], "niveaux de mission non croissants");
  }
  for (let i = 1; i < MISSIONS.length; i++) {
    assert.ok(
      MISSIONS[i].rewards.exp > MISSIONS[i - 1].rewards.exp,
      "récompenses non croissantes"
    );
  }
  assert.equal(RANK_INFO[MISSIONS[0].rank].label, "Rang D");
  assert.equal(RANK_INFO[MISSIONS[9].rank].label, "Rang S");
  assert.equal(findMission("m10-kage").unlockLevel, 34);
  assert.equal(findMission("m9-sceau").rank, "S");
  assert.throws(() => findMission("inexistante"));
});

test("combat : jutsu consomme du chakra, repli en attaque simple", () => {
  const mission = findMission("m1-patrouille");
  const combat = createCombat({
    mission,
    playerLevel: 5,
    stats: { force: 30, agilite: 25, chakra: 40, endurance: 28 },
    lead: {
      name: "Kaen",
      element: "feu",
      jutsu: { name: "Immolation du Phénix", multiplier: 2.6, chakraCost: 45 },
    },
  });
  assert.equal(combat.status, "active");
  assert.ok(combat.player.chakra >= 45);
  const jutsuTurn = resolveTurn(combat, "jutsu", () => 0.5);
  assert.ok(jutsuTurn.jutsuUsed);
  assert.equal(jutsuTurn.state.player.chakra, combat.player.chakra - 45);
  assert.ok(jutsuTurn.playerDamage > 0);
  // Ennemi de terre contre un ninja de feu : affinité neutre (×1).
  assert.equal(jutsuTurn.playerDamage, Math.floor(combat.player.atk * 2.6 * 1.0));
  // Contre un ennemi de vent (mission m2), le feu prend l'avantage (×1,25).
  const ventCombat = createCombat({
    mission: findMission("m2-recoltes"),
    playerLevel: 5,
    stats: { force: 30, agilite: 25, chakra: 40, endurance: 28 },
    lead: {
      name: "Kaen",
      element: "feu",
      jutsu: { name: "Immolation du Phénix", multiplier: 2.6, chakraCost: 45 },
    },
  });
  const ventTurn = resolveTurn(ventCombat, "jutsu", () => 0.5);
  assert.equal(
    ventTurn.playerDamage,
    Math.floor(ventCombat.player.atk * 2.6 * AFFINITY_ADVANTAGE)
  );
  // Chakra épuisé : repli automatique en attaque simple.
  const drained = {
    ...jutsuTurn.state,
    player: { ...jutsuTurn.state.player, chakra: 10 },
  };
  const fallback = resolveTurn(drained, "jutsu", () => 0.5);
  assert.ok(!fallback.jutsuUsed);
  assert.equal(fallback.state.player.chakra, 10);
});

test("combat : concentration régénère le chakra et réduit la riposte", () => {
  const mission = findMission("m1-patrouille");
  const combat = createCombat({
    mission,
    playerLevel: 2,
    stats: { force: 20, agilite: 20, chakra: 20, endurance: 20 },
    lead: null,
  });
  const drained = {
    ...combat,
    player: { ...combat.player, chakra: 0 },
  };
  const turn = resolveTurn(drained, "concentration", () => 0.5);
  const gain = Math.floor(combat.player.chakraMax * 0.35);
  assert.equal(turn.state.player.chakra, Math.min(combat.player.chakraMax, gain));
  // Riposte réduite de moitié (garde) : dégâts ennemis = base/2.
  const raw = Math.floor(turn.state.enemy.atk * 1.0);
  assert.equal(turn.enemyDamage, Math.floor(raw / 2));
  // La garde ne dure qu'un tour.
  const next = resolveTurn(turn.state, "attaque", () => 0.5);
  assert.ok(!next.state.guard);
  assert.equal(next.state.turn, turn.state.turn + 1);
});

test("combat : victoire déterministe et défaite", () => {
  const mission = findMission("m1-patrouille");
  let combat = createCombat({
    mission,
    playerLevel: 40,
    stats: { force: 400, agilite: 100, chakra: 300, endurance: 400 },
    lead: {
      name: "Kaguya",
      element: "vent",
      jutsu: { name: "Pleurs d'Étoiles Filantes", multiplier: 2.85, chakraCost: 52 },
    },
  });
  let guard = 0;
  while (combat.status === "active" && guard < 50) {
    combat = resolveTurn(combat, "attaque", () => 1).state;
    guard += 1;
  }
  assert.equal(combat.status, "victory");
  assert.equal(combat.enemy.hp, 0);

  const impossible = createCombat({
    mission: findMission("m8-demon"),
    playerLevel: 1,
    stats: { force: 12, agilite: 10, chakra: 12, endurance: 9 },
    lead: null,
  });
  let doomed = impossible;
  let guard2 = 0;
  while (doomed.status === "active" && guard2 < 200) {
    doomed = resolveTurn(doomed, "attaque", () => 1).state;
    guard2 += 1;
  }
  assert.equal(doomed.status, "defeat");
  assert.equal(doomed.player.hp, 0);
});

test("récompenses de mission : première victoire doublée, multiplicateur appliqué", () => {
  const mission = findMission("m2-recoltes");
  const first = missionRewards(mission, [], 1);
  assert.ok(first.firstClear);
  assert.equal(first.exp, mission.rewards.exp * 2);
  assert.equal(first.ryo, mission.rewards.ryo * 2);
  assert.equal(first.fragments, mission.rewards.fragments * 2);
  const again = missionRewards(mission, [mission.id], 1);
  assert.ok(!again.firstClear);
  assert.equal(again.exp, mission.rewards.exp);
  const boosted = missionRewards(mission, [], 1.2);
  assert.equal(boosted.exp, Math.floor(mission.rewards.exp * 2 * 1.2));
});


// --- ninja-progression.ts : grades, évolution, affinités ----------------------

test("grades : multiplicateur par étoile et coût d'évolution croissant", () => {
  assert.equal(gradeMultiplier(1), 1);
  assert.equal(gradeMultiplier(3), 1.3);
  assert.equal(gradeMultiplier(MAX_GRADE), 1.6);
  assert.ok(!canEvolve(MAX_GRADE));
  assert.ok(canEvolve(1));
  const costs = [1, 2, 3, 4].map((g) => evolutionCost(g));
  for (let i = 1; i < costs.length; i++) {
    assert.ok(costs[i].fragments > costs[i - 1].fragments);
    assert.ok(costs[i].ryo > costs[i - 1].ryo);
  }
  assert.throws(() => evolutionCost(MAX_GRADE));
});

test("évolution : consommation de fragments et ryō, bornes respectées", () => {
  const kaen = NINJAS.find((n) => n.id === "kaen");
  if (!kaen) throw new Error("ninja de test manquant");
  let state = { ...createDefaultState(0), ninjas: ["kaen"], team: ["kaen"], ryo: 100_000, fragments: 10_000 };
  for (let grade = 1; grade < MAX_GRADE; grade++) {
    const cost = evolutionCost(grade);
    const before = { fragments: state.fragments, ryo: state.ryo };
    state = evolveNinja(state, "kaen");
    assert.equal(state.fragments, before.fragments - cost.fragments);
    assert.equal(state.ryo, before.ryo - cost.ryo);
    assert.equal(state.ninjaGrades["kaen"], grade + 1);
  }
  assert.throws(() => evolveNinja(state, "kaen")); // grade maximum
  assert.throws(() => evolveNinja({ ...state, fragments: 0, ryo: 0, ninjaGrades: { kaen: 1 } }, "kaen"));
  assert.throws(() => evolveNinja(state, "inexistant"));
});

test("évolution : bonus d'affinité à chaque passage de grade", () => {
  let state = { ...createDefaultState(0), ninjas: ["kaen"], team: ["kaen"], ryo: 100_000, fragments: 10_000 };
  state = evolveNinja(state, "kaen");
  assert.equal(state.ninjaGrades["kaen"], 2);
  assert.equal(state.ninjaAffinity["kaen"], AFFINITY_PER_EVOLUTION);
});

test("éveil : grade maximum requis, coûts croissants, plafond et bonus d'affinité", () => {
  const kaen = NINJAS.find((n) => n.id === "kaen");
  if (!kaen) throw new Error("ninja de test manquant");
  let state = {
    ...createDefaultState(0),
    ninjas: ["kaen"],
    team: ["kaen"],
    ryo: 10_000_000,
    fragments: 1_000_000,
    ninjaGrades: { kaen: MAX_GRADE },
  };
  assert.throws(() => awakenNinja({ ...state, ninjaGrades: { kaen: 1 } }, "kaen"));
  assert.throws(() => awakenNinja(state, "inexistant"));
  const costs = [0, 1, 2].map((a) => awakeningCost(a));
  for (let i = 1; i < costs.length; i++) {
    assert.ok(costs[i].fragments > costs[i - 1].fragments);
    assert.ok(costs[i].ryo > costs[i - 1].ryo);
  }
  assert.throws(() => awakeningCost(MAX_AWAKENINGS));
  assert.ok(canAwaken(0) && !canAwaken(MAX_AWAKENINGS));
  for (let a = 0; a < MAX_AWAKENINGS; a++) {
    const cost = awakeningCost(a);
    const f0 = state.fragments;
    const r0 = state.ryo;
    const a0 = state.ninjaAffinity["kaen"] ?? 0;
    state = awakenNinja(state, "kaen");
    assert.equal(state.ninjaAwakenings["kaen"], a + 1);
    assert.equal(state.fragments, f0 - cost.fragments);
    assert.equal(state.ryo, r0 - cost.ryo);
    assert.equal(state.ninjaAffinity["kaen"], a0 + AFFINITY_PER_EVOLUTION);
  }
  assert.throws(() => awakenNinja(state, "kaen")); // éveil maximum
  // Statistiques : +10 % par éveil au-delà du grade 5.
  assert.ok(Math.abs(awakenMultiplier(MAX_AWAKENINGS) - 1.3) < 1e-9);
  assert.equal(
    effectiveNinja(kaen, MAX_GRADE, 0, MAX_AWAKENINGS).atk,
    Math.floor(kaen.atk * (gradeMultiplier(MAX_GRADE) * awakenMultiplier(MAX_AWAKENINGS)))
  );
});

test("migration : éveils par défaut à 0 et bornés à 3", () => {
  const s = migrateState({ ninjas: ["kaen"], ninjaAwakenings: { kaen: 99 } }, 0);
  assert.equal(s.ninjaAwakenings["kaen"], 3);
  assert.equal(migrateState(null, 0).ninjaAwakenings["kaen"], undefined);
});

test("migration : niveaux et exp des ninjas par défaut et bornés", () => {
  const s = migrateState({ ninjas: ["kaen"], ninjaLevels: { kaen: 99 }, ninjaExp: { kaen: -5 } }, 0);
  assert.equal(s.ninjaLevels["kaen"], 30);
  assert.equal(s.ninjaExp["kaen"], 0);
  assert.equal(migrateState(null, 0).ninjaLevels["kaen"], undefined);
});

test("bannière : vedette hebdomadaire, pitié = SSR vedette, doublons convertis en fragments", () => {
  const WEEK = 7 * 24 * 3_600_000;
  const a = featuredSSR(0);
  const b = featuredSSR(WEEK);
  assert.equal(featuredSSR(0).id, a.id); // déterministe
  assert.notEqual(a.id, b.id); // rotation hebdomadaire (pool SSR > 1)
  assert.equal(featuredSSR(WEEK).id, b.id);
  // Pitié en mode bannière : le SSR obtenu est la vedette de la semaine.
  const feat = featuredSSR();
  const pityState = { ...createDefaultState(0), ryo: 1_000_000, pity: GACHA.PITY_LIMIT - 1 };
  const r = pullGacha(pityState, () => 0.999, true);
  assert.equal(r.outcome.kind, "ninja");
  if (r.outcome.kind === "ninja") {
    assert.equal(r.outcome.ninja.rarity, "SSR");
    assert.equal(r.outcome.ninja.id, feat.id);
  }
  assert.equal(r.state.pity, 0);
  // Doublon de la vedette : +50 fragments, pas de nouveau ninja.
  const owned = {
    ...createDefaultState(0),
    ryo: 1_000_000,
    ninjas: [feat.id],
    team: [feat.id],
  };
  const r2 = pullGacha(owned, () => 0.01, true); // roll < BANNER_SSR_RATE, puis vedette
  assert.equal(r2.outcome.kind, "ninja");
  if (r2.outcome.kind === "ninja") {
    assert.equal(r2.outcome.isNew, false);
    assert.equal(r2.outcome.ninja.id, feat.id);
  }
  assert.equal(r2.state.fragments, GACHA.DUPLICATE_FRAGMENTS.SSR);
  assert.equal(r2.state.ninjas.length, 1);
  // Sans bannière, la pitié donne un SSR quelconque (taux classique).
  const r3 = pullGacha(pityState, () => 0.999, false);
  if (r3.outcome.kind === "ninja") assert.equal(r3.outcome.ninja.rarity, "SSR");
});

test("équipement : amélioration payante croissante, plafond, niveaux et bonus de set dans computeStats", () => {
  const rich = { ...createDefaultState(0), ryo: 1_000_000 };
  const empty: OwnedEquipment = {
    owned: [],
    equipped: { arme: null, artefact: null, tenue: null, talisman: null },
    levels: {},
  };
  const bought = buyItem(rich, empty, "katana-brume");
  const player = bought.player;
  const eq = bought.equipment;
  assert.equal(eq.levels["katana-brume"] ?? 0, 0);
  const c0 = enhanceCost(0, "rare");
  const e1 = enhanceItem(player, eq, "katana-brume");
  assert.equal(e1.equipment.levels["katana-brume"], 1);
  assert.equal(e1.player.ryo, player.ryo - c0);
  assert.ok(enhanceCost(1, "rare") > c0);
  assert.ok(enhanceCost(0, "epique") > enhanceCost(0, "commun"));
  assert.throws(() => enhanceItem(player, empty, "katana-brume")); // non possédé
  const maxedEq: OwnedEquipment = { ...eq, levels: { "katana-brume": MAX_ITEM_LEVEL } };
  assert.throws(() => enhanceItem({ ...rich, ryo: 10_000_000 }, maxedEq, "katana-brume"));
  // computeStats intègre le niveau de l'article (+10 % de bonus par niveau).
  const state = { ...createDefaultState(0), ninjas: ["kaen"], team: ["kaen"] };
  const one = { arme: "katana-brume" as string | null, artefact: null, tenue: null, talisman: null };
  const base = computeStats(state, one, {});
  const up = computeStats(state, one, { "katana-brume": MAX_ITEM_LEVEL });
  assert.ok(up.force > base.force);
  // Bonus de set « givre » : katana-brume + foulard-givre équipés.
  const two = { arme: "katana-brume" as string | null, artefact: "foulard-givre" as string | null, tenue: null, talisman: null };
  const sp = setProgress(two);
  assert.equal(sp.length, 1);
  assert.equal(sp[0].setId, "givre");
  assert.equal(sp[0].active, true);
  const withSet = computeStats(state, two, {});
  const withoutSecond = computeStats(state, one, {});
  assert.ok(withSet.agilite >= withoutSecond.agilite + 20); // bonus propre du foulard
  assert.equal(setProgress(one).length, 1); // set partiel non actif
  assert.equal(setProgress(one)[0].active, false);
});

test("niveaux de ninja : exp en cascade, plafond, multiplicateur et stats effectives", () => {
  const kaen = NINJAS.find((n) => n.id === "kaen");
  if (!kaen) throw new Error("ninja de test manquant");
  const state = { ...createDefaultState(0), ninjas: ["kaen"], team: ["kaen"] };
  assert.equal(ninjaLevelOf(state, "kaen"), 1);
  assert.equal(ninjaExpOf(state, "kaen"), 0);
  const amount = expForNinjaLevel(1) + expForNinjaLevel(2) + 10;
  const r = gainNinjaExp(state, "kaen", amount);
  assert.equal(ninjaLevelOf(r.state, "kaen"), 3);
  assert.equal(r.levelsGained, 2);
  assert.equal(ninjaExpOf(r.state, "kaen"), 10);
  // Ninja non possédé : aucun gain.
  assert.equal(gainNinjaExp(state, "raiden", 100).levelsGained, 0);
  // Plafond de niveau : exp remise à zéro.
  const maxed = gainNinjaExp(
    { ...state, ninjaLevels: { kaen: MAX_NINJA_LEVEL }, ninjaExp: { kaen: 0 } },
    "kaen",
    10_000
  );
  assert.equal(ninjaLevelOf(maxed.state, "kaen"), MAX_NINJA_LEVEL);
  assert.equal(ninjaExpOf(maxed.state, "kaen"), 0);
  assert.equal(levelMultiplier(1), 1);
  assert.ok(Math.abs(levelMultiplier(MAX_NINJA_LEVEL) - 1.58) < 1e-9);
  const base = effectiveNinja(kaen, 1, 0, 0, 1);
  const lv10 = effectiveNinja(kaen, 1, 0, 0, 10);
  assert.equal(
    lv10.atk,
    Math.floor(kaen.atk * (gradeMultiplier(1) * awakenMultiplier(0) * levelMultiplier(10)))
  );
  assert.ok(lv10.atk > base.atk);
});

test("statistiques effectives : grade et affinité cumulés", () => {
  const raiden = NINJAS.find((n) => n.id === "raiden");
  if (!raiden) throw new Error("ninja de test manquant");
  const base = effectiveNinja(raiden, 1, 0);
  const evolved = effectiveNinja(raiden, 3, 0);
  assert.equal(evolved.atk, Math.floor(raiden.atk * 1.3));
  assert.ok(evolved.atk > base.atk && evolved.hp > base.hp);
  // Affinité rang S : +10 % de dégâts au multiplicateur.
  const bonded = effectiveNinja(raiden, 1, 3000);
  assert.equal(bonded.damageMultiplier, gradeMultiplier(1) * 1.1);
});

test("affinités : rangs E à S, bonus par palier, gains plafonnés", () => {
  assert.equal(AFFINITY_RANKS.length, 6);
  assert.equal(affinityRankFor(0).id, "E");
  assert.equal(affinityRankFor(100).id, "D");
  assert.equal(affinityRankFor(700).id, "B");
  assert.equal(affinityRankFor(2500).id, "S");
  assert.equal(affinityBonus(0), 1);
  assert.equal(affinityBonus(2500), 1.1);
  assert.equal(nextAffinityRank(150)?.id, "C");
  assert.equal(nextAffinityRank(3000), null);
  let state = { ...createDefaultState(0), ninjas: ["kaen"], team: ["kaen"] };
  state = addAffinityPoints(state, "kaen", AFFINITY_PER_MISSION * 2);
  assert.equal(state.ninjaAffinity["kaen"], AFFINITY_PER_MISSION * 2);
  // Ninja non possédé : aucun effet.
  const unchanged = addAffinityPoints(state, "raiden", 100);
  assert.equal(unchanged.ninjaAffinity["raiden"], undefined);
});

test("groupe actif : composition filtrée et synergie par éléments", () => {
  let state = { ...createDefaultState(0), ninjas: ["kaen", "raiden", "yuki", "mizu"] };
  // Doublon, ninja non possédé et dépassement : tout est neutralisé.
  state = setTeam(state, ["raiden", "raiden", "inexistant", "kaen", "yuki", "mizu"]);
  assert.deepEqual(state.team, ["raiden", "kaen", "yuki"]);
  // Synergie : 3 éléments distincts (foudre, feu, eau) = +12 % ATQ, +9 % PV.
  const synergy = teamSynergy(state.team, NINJAS);
  assert.equal(synergy.distinctElements, 3);
  assert.equal(synergy.atkMultiplier, 1.12);
  assert.equal(synergy.hpMultiplier, 1.09);
  const mono = teamSynergy(["mizu"], NINJAS);
  assert.equal(mono.atkMultiplier, 1.04);
});

// --- combat.ts : nouvelles options (soin, esquive, assaut de groupe) ----------

test("combat : sutra de soin restaurant 30 % des PV, deux par combat", () => {
  const mission = findMission("m1-patrouille");
  const combat = createCombat({
    mission,
    playerLevel: 3,
    stats: { force: 20, agilite: 20, chakra: 20, endurance: 20 },
    lead: null,
  });
  const wounded = {
    ...combat,
    player: { ...combat.player, hp: Math.floor(combat.player.hpMax * 0.2) },
  };
  const turn = resolveTurn(wounded, "soin", () => 0.5);
  const heal = Math.floor(combat.player.hpMax * 0.3);
  // Le soin précède la riposte ennemie (variance 1,0, affinité neutre).
  const enemyStrike = combat.enemy.atk;
  assert.equal(
    turn.state.player.hp,
    Math.floor(combat.player.hpMax * 0.2) + heal - enemyStrike
  );
  assert.equal(turn.state.healUses, 1);
  const turn2 = resolveTurn(turn.state, "soin", () => 0.5);
  assert.equal(turn2.state.healUses, 0);
  const turn3 = resolveTurn(turn2.state, "soin", () => 0.5);
  assert.equal(turn3.state.healUses, 0);
  assert.ok(turn3.state.log.some((l) => l.includes("sutra")));
});

test("combat : esquive réussie ou manquée (60 %, déterministe)", () => {
  const mission = findMission("m1-patrouille");
  const combat = createCombat({
    mission,
    playerLevel: 3,
    stats: { force: 20, agilite: 20, chakra: 20, endurance: 20 },
    lead: null,
  });
  // rng : variance du joueur = 0,9 + 0,1 x 0,5 ; esquive tirée ensuite.
  const evaded = resolveTurn(combat, "esquive", () => 0.5);
  assert.equal(evaded.enemyDamage, 0); // 0,5 < 0,6 : esquive réussie
  assert.ok(evaded.state.log[0].includes("esquivé"));
  // rng > 0,6 : l'esquive échoue, la riposte frappe.
  const failed = resolveTurn(combat, "esquive", () => 0.95);
  assert.ok(failed.enemyDamage > 0);
  assert.ok(failed.state.log.some((l) => l.includes("esquive manquée")));
});

test("combat : assaut de groupe, unique et conditionné au groupe actif", () => {
  const mission = findMission("m1-patrouille");
  const duo = createCombat({
    mission,
    playerLevel: 5,
    stats: { force: 30, agilite: 25, chakra: 40, endurance: 28 },
    lead: { name: "Kaen", element: "feu", jutsu: { name: "Immolation du Phénix", multiplier: 2.6, chakraCost: 45 } },
    teamSize: 2,
  });
  const strike = resolveTurn(duo, "assaut", () => 0.5);
  assert.equal(strike.state.assaultUsed, true);
  assert.ok(strike.playerDamage >= Math.floor(duo.player.atk * 0.6));
  assert.ok(strike.state.log.some((l) => l.includes("Assaut de groupe")));
  // Second assaut : refusé, repli en attaque simple.
  const again = resolveTurn(strike.state, "assaut", () => 0.5);
  assert.ok(again.state.log.some((l) => l.includes("déjà utilisé")));
  // Groupe solo : assaut indisponible.
  const solo = createCombat({
    mission,
    playerLevel: 5,
    stats: { force: 30, agilite: 25, chakra: 40, endurance: 28 },
    lead: null,
    teamSize: 1,
  });
  const refused = resolveTurn(solo, "assaut", () => 0.5);
  assert.ok(refused.state.log.some((l) => l.includes("Aucun partenaire")));
});

test("combat : synergie du groupe appliquée aux PV et à l'attaque", () => {
  const mission = findMission("m1-patrouille");
  const stats = { force: 30, agilite: 25, chakra: 40, endurance: 28 };
  const solo = createCombat({ mission, playerLevel: 5, stats, lead: null, teamSize: 1 });
  const trio = createCombat({
    mission,
    playerLevel: 5,
    stats,
    lead: null,
    teamSize: 3,
    synergy: { distinctElements: 3, atkMultiplier: 1.12, hpMultiplier: 1.09 },
  });
  assert.equal(trio.player.hpMax, Math.floor(solo.player.hpMax * 1.09));
  assert.equal(trio.player.atk, Math.floor(solo.player.atk * 1.12));
});

// --- rpg.ts : inventaire 4 emplacements et titres ------------------------------

test("équipement : quatre emplacements et nouveaux articles cohérents", () => {
  assert.deepEqual(SLOTS, ["arme", "artefact", "tenue", "talisman"]);
  const slotsUsed = new Set(EQUIPMENT.map((e) => e.slot));
  assert.deepEqual([...slotsUsed].sort(), ["arme", "artefact", "talisman", "tenue"]);
  for (const slot of SLOTS) {
    assert.ok(EQUIPMENT.some((e) => e.slot === slot));
  }
  // Chaque emplacement propose au moins un article achetable.
  for (const slot of SLOTS) {
    assert.ok(EQUIPMENT.some((e) => e.slot === slot && e.price > 0));
  }
});

test("échoppe : achat et équipement sur les quatre emplacements", () => {
  let player = { ...createDefaultState(0), ryo: 10_000 };
  let equipment = {
    owned: [] as string[],
    equipped: { arme: null, artefact: null, tenue: null, talisman: null },
  };
  const kimono = buyItem(player, equipment, "kimono-aube");
  assert.ok(kimono.equipment.equipped.tenue === "kimono-aube"); // auto-équipement
  player = kimono.player;
  equipment = kimono.equipment;
  const talisman = buyItem(player, equipment, "omamori-renard");
  assert.equal(talisman.equipment.equipped.talisman, "omamori-renard");
  // Les bonus de chaque emplacement s'additionnent dans les statistiques.
  const withAll = computeStats(
    { ...player, level: 5 },
    { ...talisman.equipment.equipped, arme: "kunai", artefact: "collier-onde" }
  );
  const unequipped = computeStats({ ...player, level: 5 }, {
    arme: null, artefact: null, tenue: null, talisman: null,
  });
  assert.ok(withAll.endurance > unequipped.endurance);
  assert.ok(withAll.agilite > unequipped.agilite);
});

test("titres : déverrouillage par niveau et sélection cohérente", () => {
  assert.equal(TITLES.length, 10);
  const atLevel1 = unlockedTitles(1).map((t) => t.id);
  assert.deepEqual(atLevel1, [
    "aspirant",
    "champion-guilde",
    "collectionneur",
    "lame-eternelle",
    "legende-village",
  ]);
  const atLevel40 = unlockedTitles(40).map((t) => t.id);
  assert.equal(atLevel40.length, 10);
  assert.ok(atLevel40.includes("foudre-kage"));
});

test("titres à exploits : débloqués par succès, codex ou guilde, pas seulement par niveau", () => {
  const empty: TitleContext = { achievements: [], codexClaimed: [], inGuild: false };
  const champion = TITLES.find((t) => t.id === "champion-guilde")!;
  const collector = TITLES.find((t) => t.id === "collectionneur")!;
  const lame = TITLES.find((t) => t.id === "lame-eternelle")!;
  const legende = TITLES.find((t) => t.id === "legende-village")!;

  // niveau 1 mais aucun exploit : rien de débloqué côté exploits
  assert.ok(availableTitles(1, empty).map((t) => t.id).includes("aspirant"));
  assert.ok(!titleUnlocked(champion, 1, empty));
  assert.ok(!titleUnlocked(collector, 1, empty));
  assert.ok(!titleUnlocked(lame, 1, empty));
  assert.ok(!titleUnlocked(legende, 1, empty));

  const full: TitleContext = {
    achievements: ["star-5"],
    codexClaimed: ["c-8", "c-16"],
    inGuild: true,
  };
  assert.ok(titleUnlocked(champion, 1, full));
  assert.ok(titleUnlocked(collector, 1, full));
  assert.ok(titleUnlocked(lame, 1, full));
  assert.ok(titleUnlocked(legende, 1, full));
  // niveau 1 : « aspirant » (niveau) + les 4 titres d'exploits = 5
  assert.equal(availableTitles(1, full).length, 5);
  // niveau insuffisant bloque même avec l'exploit
  assert.ok(!titleUnlocked(TITLES.find((t) => t.id === "foudre-kage")!, 30, full));
});

// --- leaderboard.ts : score de puissance et classement global -------------------

test("score de puissance : décomposition et croissance", () => {
  const fresh = createDefaultState(0);
  const freshScore = computePowerScore(fresh, 0);
  assert.equal(freshScore.levelScore, 100);
  assert.equal(freshScore.collectionScore, 0);
  assert.ok(freshScore.total > 0);
  // Collection évoluée : le score suit les grades et les affinités.
  const collector: typeof fresh = {
    ...fresh,
    level: 20,
    ryo: 50_000,
    ninjas: ["kaen", "raiden", "yuki"],
    ninjaGrades: { kaen: 5, raiden: 3, yuki: 1 },
    ninjaAffinity: { kaen: 2500, raiden: 700, yuki: 0 },
  };
  const collectorScore = computePowerScore(collector, 8);
  assert.ok(collectorScore.collectionScore > 0);
  assert.ok(collectorScore.total > freshScore.total);
  // Les grades augmentent le score à collection égale.
  const ungraded = computePowerScore({ ...collector, ninjaGrades: {} }, 8);
  assert.ok(collectorScore.collectionScore > ungraded.collectionScore);
});

test("classement global : tri, rang du joueur et égalités déterministes", () => {
  const self = { pseudo: "Benji", level: 15, power: 8_000, guildTag: "SKU" };
  const view = mergeIntoLeaderboard(SAMPLE_LEADERBOARD, self);
  assert.ok(view.entries.length === SAMPLE_LEADERBOARD.length + 1);
  // Ordre strictement décroissant.
  for (let i = 1; i < view.entries.length; i++) {
    assert.ok(view.entries[i - 1].power >= view.entries[i].power);
  }
  assert.equal(view.entries[view.selfRank - 1].isSelf, true);
  // Égalité de puissance : le niveau le plus haut passe devant.
  const tied = mergeIntoLeaderboard(
    [{ pseudo: "Rival", level: 10, power: 8_000, guildTag: null }],
    self
  );
  assert.equal(tied.entries[0].pseudo, "Benji"); // niveau 15 > 10
  assert.equal(tied.selfRank, 1);
});

test("classement : ligues, DTO serveur validé et rejeté", () => {
  assert.equal(powerTier(0).label, "Ligue Bronze");
  assert.equal(powerTier(6_000).label, "Ligue Argent");
  assert.equal(powerTier(12_000).label, "Ligue Or");
  assert.equal(powerTier(25_000).label, "Ligue Légende");
  assert.equal(POWER_TIERS.length, 5);
  const dto = {
    updatedAt: Date.now(),
    entries: SAMPLE_LEADERBOARD.map((e) => ({
      pseudo: e.pseudo,
      level: e.level,
      power: e.power,
      guildTag: e.guildTag,
    })),
  };
  assert.ok(validateLeaderboardDto(dto).ok);
  assert.ok(!validateLeaderboardDto(null).ok);
  assert.ok(!validateLeaderboardDto({ ...dto, entries: "pas une liste" }).ok);
  assert.equal(toDomainEntries(dto).length, SAMPLE_LEADERBOARD.length);
});

// --- dailies.ts : quêtes quotidiennes rotatives ---------------------------------

test("quotidiennes : rotation déterministe de 3 quêtes par jour", () => {
  const t = Date.now();
  const a = dailyQuestsFor(t).map((q) => q.id);
  assert.deepEqual(a, dailyQuestsFor(t).map((q) => q.id));
  assert.equal(a.length, 3);
  assert.equal(new Set(a).size, 3);
  assert.ok(a.every((id) => DAILY_POOL.some((q) => q.id === id)));
  const next = dailyQuestsFor(t + 86_400_000);
  assert.equal(next.length, 3);
  assert.ok(next.every((q) => DAILY_POOL.includes(q)));
  assert.equal(dateKeyOf(new Date("2026-11-30T10:00:00").getTime()), "2026-11-30");
});

test("quotidiennes : snapshot de jour, progression delta plafonnée, réclamation unique", () => {
  const day1 = new Date("2026-11-30T10:00:00").getTime();
  const day2 = day1 + 86_400_000;
  const q = dailyQuestsFor(day1)[0];
  const base = { exp_cumule: 100, victoires: 0, invocations: 0, mini_jeux: 0 };
  const d = rollDailies(createDailiesState(day1 - 86_400_000), base, day1); // bascule : snapshot figé
  assert.equal(d.dateKey, dateKeyOf(day1));
  assert.equal(d.base[q.counter], base[q.counter]);
  const mid = { ...base, [q.counter]: base[q.counter] + Math.floor(q.amount / 2) };
  assert.equal(dailyProgress(q, d, mid), Math.floor(q.amount / 2));
  const full = { ...base, [q.counter]: base[q.counter] + q.amount + 50 };
  assert.equal(dailyProgress(q, d, full), q.amount); // plafonné à l'objectif
  assert.throws(() => claimDaily(q, d, mid, day1)); // objectif incomplet
  const claimed = claimDaily(q, d, full, day1);
  assert.ok(claimed.claimed.includes(q.id));
  assert.throws(() => claimDaily(q, claimed, full, day1)); // double réclamation
  const other = DAILY_POOL.find((x) => !dailyQuestsFor(day1).some((y) => y.id === x.id));
  if (other) assert.throws(() => claimDaily(other, d, full, day1)); // hors rotation
  const next = rollDailies(claimed, full, day2); // lendemain : reset
  assert.equal(next.dateKey, dateKeyOf(day2));
  assert.deepEqual(next.claimed, []);
  assert.equal(next.base[q.counter], full[q.counter]);
});

// --- achievements.ts / guild-quest.ts / pont ----------------------------------

test("succès : évaluation idempotente et réclamation unique", () => {
  const base = { ...createDefaultState(0), level: 5, ninjas: ["kaen"], team: ["kaen"], ryo: 10_000 };
  const ctx = {
    player: base,
    counters: { exp_cumule: 0, victoires: 0, invocations: 20, mini_jeux: 0 },
    missionsCleared: 0,
    miniGames: {},
    guild: { guildId: "g1", contribution: 0, joinedAt: 0 },
    vipActive: false,
  };
  let st = evaluateAchievements(ctx, createAchievementsState());
  const ids = [...st.unlocked];
  for (const id of ["level-5", "first-ninja", "invoker-20", "rich-10k", "guildie"]) {
    assert.ok(ids.includes(id), id);
  }
  assert.ok(!ids.includes("star-5"));
  st = evaluateAchievements(ctx, st); // idempotent
  assert.deepEqual([...st.unlocked].sort(), [...ids].sort());
  assert.throws(() => claimAchievement(st, "star-5")); // pas débloqué
  const c = claimAchievement(st, "level-5");
  assert.ok(c.claimed.includes("level-5"));
  assert.throws(() => claimAchievement(c, "level-5")); // déjà réclamé
  assert.throws(() => claimAchievement(st, "inconnu"));
  assert.ok(ACHIEVEMENTS.length >= 12);
});

test("quête de guilde hebdomadaire : rotation ISO, snapshot, progression, réclamation", () => {
  const t = Date.now();
  const key = weekKeyOf(t);
  assert.match(key, /^\d{4}-W\d{2}$/);
  const q = guildQuestFor(t);
  assert.ok(GUILD_QUEST_POOL.includes(q));
  assert.equal(guildQuestFor(t).id, q.id); // déterministe
  const membership = { guildId: "g1", contribution: 100, joinedAt: 0 };
  const prev = createGuildQuestState(t - 8 * 86_400_000); // semaine précédente
  const st = rollGuildQuest(prev, membership, t); // bascule : snapshot figé
  assert.equal(st.weekKey, key);
  assert.equal(st.baseContribution, 100);
  assert.equal(st.claimed, false);
  assert.equal(guildQuestProgress(q, st, membership), 0);
  const full = { ...membership, contribution: 100 + q.amount + 10 };
  assert.equal(guildQuestProgress(q, st, full), q.amount); // plafonné
  assert.throws(() => claimGuildQuest(q, st, membership, t)); // incomplet
  assert.throws(() => claimGuildQuest(q, st, null, t)); // sans guilde
  const c = claimGuildQuest(q, st, { ...membership, contribution: 100 + q.amount }, t);
  assert.equal(c.claimed, true);
  assert.throws(() => claimGuildQuest(q, c, full, t)); // double réclamation
  const nextWeek = rollGuildQuest(c, full, t + 8 * 86_400_000); // semaine suivante : reset
  assert.notEqual(nextWeek.weekKey, key);
  assert.equal(nextWeek.claimed, false);
});

test("mini-jeu Pont de corde : scoring par précision sur 5 essais", () => {
  const p = createDefaultState(0);
  const fail = pontReward(p, 1, PONT_ROUNDS);
  assert.equal(fail.success, false);
  assert.ok(fail.ryo >= 5);
  const win = pontReward(p, 4, PONT_ROUNDS);
  assert.equal(win.success, true);
  assert.ok(win.exp > 0 && win.ryo > 0);
  assert.equal(miniGameReward(p, "pont", 4, PONT_ROUNDS).success, true);
  assert.equal(MINI_GAMES.length, 6);
});

test("mini-jeu Énigme du Sage : scoring par bonnes réponses sur 5 questions", () => {
  const p = { ...createDefaultState(0), level: 1 };
  assert.equal(ENIGME_ROUNDS, 5);
  assert.ok(ENIGME_POOL.length >= ENIGME_ROUNDS);
  for (const q of ENIGME_POOL) {
    assert.ok(q.answers.length >= 3);
    assert.ok(q.correct >= 0 && q.correct < q.answers.length);
  }
  // 5/5 : succès, grosses récompenses ; 2/5 : échec, consolation en ryō
  const win = enigmeReward(p, 5, 5);
  assert.equal(win.success, true);
  assert.ok(win.exp > 0 && win.ryo > 0);
  const fail = enigmeReward(p, 1, 5);
  assert.equal(fail.success, false);
  assert.equal(fail.exp, 0);
  assert.ok(fail.ryo >= 5);
  assert.equal(miniGameReward(p, "enigme", 4, 5).success, true);
  assert.equal(miniGameReward(p, "enigme", 0, 0).success, false);
});

// --- talents des ninjas / boss de guilde --------------------------------------

test("talents : achat en fragments, unicité, bonus cumulés dans effectiveNinja", () => {
  const kaen = NINJAS.find((n) => n.id === "kaen");
  if (!kaen) throw new Error("ninja de test manquant");
  let state = { ...createDefaultState(0), ninjas: ["kaen"], team: ["kaen"], fragments: 1000 };
  const t0 = TALENTS[0];
  state = unlockTalent(state, "kaen", t0.id);
  assert.deepEqual(talentsOf(state, "kaen"), [t0.id]);
  assert.equal(state.fragments, 1000 - t0.cost);
  assert.throws(() => unlockTalent(state, "kaen", t0.id)); // déjà débloqué
  assert.throws(() => unlockTalent(state, "raiden", t0.id)); // non possédé
  assert.throws(() => unlockTalent(state, "kaen", "inconnu")); // inconnu
  assert.throws(() => unlockTalent({ ...state, fragments: 0 }, "kaen", TALENTS[1].id)); // fonds insuffisants
  const bonus = talentBonusOf(state, "kaen");
  assert.ok(Math.abs(bonus.atk - (TALENTS[0].bonus.atk ?? 0)) < 1e-9);
  const base = effectiveNinja(kaen, 1, 0, 0, 1);
  const withTalent = effectiveNinja(kaen, 1, 0, 0, 1, bonus);
  assert.ok(withTalent.atk > base.atk);
  // migration : talents par défaut et filtrés
  const m = migrateState({ ninjas: ["kaen"], ninjaTalents: { kaen: ["fer", 42, "x"] } }, 0);
  assert.deepEqual(m.ninjaTalents["kaen"], ["fer", "x"]);
  assert.equal(migrateState(null, 0).ninjaTalents["kaen"], undefined);
});

test("boss de guilde : rotation hebdo, dégâts par victoire, vaincu puis réclamé une fois", () => {
  const t = Date.now();
  const boss = guildBossFor(t);
  assert.ok(GUILD_BOSS_POOL.includes(boss));
  assert.equal(guildBossFor(t).id, boss.id); // déterministe
  const player = { ...createDefaultState(0), level: 10 };
  const dmg = bossDamagePerVictory(player);
  assert.equal(dmg, 100 + 10 * 25);
  let st = createGuildBossState(t);
  assert.equal(st.hp, boss.hpMax);
  assert.equal(st.defeated, false);
  const membership = { guildId: "g1", contribution: 0, joinedAt: 0 };
  // dégâts jusqu'à la défaite
  const hits = Math.ceil(boss.hpMax / dmg);
  for (let i = 0; i < hits; i++) st = damageGuildBoss(st, dmg, t);
  assert.equal(st.hp, 0);
  assert.equal(st.defeated, true);
  assert.throws(() => claimGuildBoss(st, null, t)); // sans guilde
  assert.throws(() => claimGuildBoss(createGuildBossState(t), membership, t)); // non vaincu
  const c = claimGuildBoss(st, membership, t);
  assert.equal(c.claimed, true);
  assert.throws(() => claimGuildBoss(c, membership, t)); // double réclamation
  // semaine suivante : nouveau boss
  const next = rollGuildBoss(c, t + 8 * 86_400_000);
  assert.notEqual(next.weekKey, st.weekKey);
  assert.equal(next.hp, guildBossFor(t + 8 * 86_400_000).hpMax);
  assert.equal(next.defeated, false);
});

// --- missions rang S supplémentaires / entraînement au dojo ---------------

test("missions S : boss Kage des Ombres et gardien du sceau bien calibrés", () => {
  const m10 = findMission("m10-kage");
  const m9 = findMission("m9-sceau");
  assert.equal(m10.rank, "S");
  assert.equal(m10.enemy.hp, 5200);
  assert.ok(m10.rewards.exp > findMission("m8-demon").rewards.exp);
  assert.ok(m9.rewards.exp > findMission("m8-demon").rewards.exp - 1);
  assert.ok(m9.unlockLevel > findMission("m8-demon").unlockLevel);
});

test("entraînement au dojo : coût en ryō, exp offerte à chaque membre du groupe", () => {
  assert.equal(dojoTrainingCost(1), 200);
  assert.equal(dojoTrainingCost(5), 1000);
  let state = {
    ...createDefaultState(0),
    ninjas: ["kaen", "raiden"],
    team: ["kaen", "raiden"],
    ryo: 5000,
  };
  const next = trainTeamNinjas(state, 2);
  assert.equal(next.ryo, 5000 - 400);
  // 150 exp offers -> niveau 3 (65 + 80 consommés en paliers), reste 5
  assert.equal(ninjaLevelOf(next, "kaen"), 3);
  assert.equal(ninjaLevelOf(next, "raiden"), 3);
  assert.equal(ninjaExpOf(next, "kaen"), 2 * TRAINING_NINJA_EXP_PER_SESSION - expForNinjaLevel(1) - expForNinjaLevel(2));
  assert.throws(() => trainTeamNinjas({ ...state, team: [] }, 1)); // groupe vide
  assert.throws(() => trainTeamNinjas({ ...state, ryo: 10 }, 1)); // fonds insuffisants
});

// --- série de connexion ----------------------------------------------------

test("série de connexion : incrément jour consécutif, reset après un trou, réclamation unique, cycle de 7", () => {
  const noon = (y: number, m: number, d: number) => new Date(y, m, d, 12, 0, 0).getTime();
  const day0 = noon(2025, 0, 10);
  const day1 = day0 + 86_400_000;
  const day5 = day0 + 5 * 86_400_000;

  let st = createStreakState(day0);
  assert.equal(st.count, 1);
  assert.equal(st.lastDay, dateKeyOf(day0));

  // même jour : aucun changement
  st = rollStreak(st, day0 + 3_600_000);
  assert.equal(st.count, 1);

  // jour suivant consécutif : +1, bonus réclamable
  st = rollStreak(st, day1);
  assert.equal(st.count, 2);
  assert.ok(canClaimStreak(st, day1));

  // réclamation unique par jour
  const claimed = claimStreak(st, day1);
  assert.equal(claimed.claimedDay, dateKeyOf(day1));
  assert.ok(!canClaimStreak(claimed, day1));
  assert.throws(() => claimStreak(claimed, day1));

  // trou de plusieurs jours : reset à 1, bonus du nouveau jour à nouveau réclamable
  st = rollStreak(claimed, day5);
  assert.equal(st.count, 1);
  assert.equal(st.claimedDay, null);
  assert.ok(canClaimStreak(st, day5));

  // cycle de récompenses : jour 7 = 1000 exp / 1500 ryō / 50 fragments, puis boucle
  assert.equal(STREAK_REWARDS.length, 7);
  const r7 = streakRewardFor(7);
  assert.equal(r7.day, 7);
  assert.equal(r7.exp, 1_000);
  assert.equal(r7.ryo, 1_500);
  assert.equal(r7.fragments, 50);
  assert.equal(streakRewardFor(8).day, 1);
  assert.equal(streakRewardFor(14).day, 7);
});

// --- événement hebdomadaire ------------------------------------------------

test("événement hebdo : rotation ISO déterministe, bonus appliqués (idle, missions, SSR)", () => {
  const monday = (y: number, m: number, d: number) => new Date(y, m, d, 12, 0, 0).getTime();
  const w0 = monday(2026, 0, 5); // un lundi
  // déterministe, et 4 semaines consécutives couvrent les 4 événements
  const ids = new Set<string>();
  for (let i = 0; i < 4; i++) {
    const t = w0 + i * 7 * 86_400_000;
    const ev = eventFor(t);
    assert.equal(ev.id, eventFor(t).id);
    ids.add(ev.id);
  }
  assert.equal(ids.size, 4);
  assert.equal(EVENT_POOL.length, 4);

  // fin de semaine = lundi suivant 00:00 locale
  const end = eventEndsAt(w0 + 86_400_000);
  assert.equal(new Date(end).getDay(), 1);
  assert.equal(new Date(end).getHours(), 0);
  assert.ok(msUntilEventEnd(w0) > 0 && msUntilEventEnd(w0) <= 7 * 86_400_000);

  // multiplicateurs dérivés des bonus de l'événement
  const ev = eventFor(w0);
  const b = ev.bonuses;
  assert.equal(eventExpMultiplier(ev), 1 + (b.expPct ?? 0) / 100);
  assert.equal(eventRyoMultiplier(ev), 1 + (b.ryoPct ?? 0) / 100);
  assert.equal(eventFragmentsMultiplier(ev), 1 + (b.fragmentsPct ?? 0) / 100);
  assert.equal(eventSsrBonus(ev), (b.ssrPct ?? 0) / 100);
  assert.equal(eventExpMultiplier(null), 1);
  assert.equal(eventSsrBonus(null), 0);

  // gains hors-ligne avec bonus d'événement
  const st = { ...createDefaultState(0), lastSeenAt: 0 };
  const rates = { expPerHour: 100, ryoPerHour: 50 };
  const plain = computeIdleGains(st, rates, 3_600_000);
  const boosted = computeIdleGains(st, rates, 3_600_000, { expPct: 20, ryoPct: 30 });
  assert.equal(plain.exp, 100);
  assert.equal(plain.ryo, 50);
  assert.equal(boosted.exp, 120);
  assert.equal(boosted.ryo, 65);

  // récompenses de mission avec bonus d'événement (première victoire x2 incluse)
  const m = findMission("m1-patrouille");
  const rPlain = missionRewards(m, [], 1);
  const rEv = missionRewards(m, [], 1, { expPct: 20, ryoPct: 30, fragmentsPct: 50 });
  assert.equal(rPlain.exp, m.rewards.exp * 2);
  assert.equal(rEv.exp, Math.floor(m.rewards.exp * 2 * 1.2));
  assert.equal(rEv.ryo, Math.floor(m.rewards.ryo * 2 * 1.3));
  assert.equal(rEv.fragments, Math.floor(m.rewards.fragments * 2 * 1.5));
  assert.deepEqual(missionRewards(m, [], 1, {}), rPlain);

  // taux SSR boosté : un roll de 0.035 rate le SSR de base (3 %) mais touche avec +2 %
  const rich = { ...createDefaultState(0), ryo: 10_000 };
  const roll035 = () => 0.035;
  const noBonus = pullGacha(rich, roll035);
  assert.ok(noBonus.outcome.kind === "ninja" && noBonus.outcome.ninja.rarity === "SR");
  const withBonus = pullGacha(rich, roll035, false, 0.02);
  assert.ok(withBonus.outcome.kind === "ninja" && withBonus.outcome.ninja.rarity === "SSR");
});

// --- codex ------------------------------------------------------------------

test("codex : paliers de collection, progression et réclamation unique", () => {
  const all = NINJAS.map((n) => n.id);
  const ssrIds = NINJAS.filter((n) => n.rarity === "SSR").map((n) => n.id);
  let state = createCodexState();
  const emptyCtx = { ownedIds: [] as string[], grades: {} as Record<string, number> };

  // rien d'atteint au départ
  assert.ok(codexStatus(emptyCtx, state).every((s) => !s.met));
  assert.throws(() => claimCodex(state, emptyCtx, "c-4"));
  assert.throws(() => claimCodex(state, emptyCtx, "inconnu"));

  // 4 ninjas -> c-4 atteint, réclamable une seule fois
  const ctx4 = { ownedIds: all.slice(0, 4), grades: {} };
  const st4 = codexStatus(ctx4, state);
  assert.ok(st4.find((s) => s.milestone.id === "c-4")!.met);
  assert.throws(() => claimCodex(state, ctx4, "c-16")); // pas encore atteint
  state = claimCodex(state, ctx4, "c-4");
  assert.ok(state.claimed.includes("c-4"));
  assert.throws(() => claimCodex(state, ctx4, "c-4")); // déjà réclamé

  // 7 SSR -> c-ssr-all atteint, mais pas c-8 (seulement 7 ninjas)
  const ctxSsr = { ownedIds: ssrIds, grades: {} };
  const stSsr = codexStatus(ctxSsr, state);
  assert.ok(stSsr.find((s) => s.milestone.id === "c-ssr-all")!.met);
  const s8 = stSsr.find((s) => s.milestone.id === "c-8")!;
  assert.equal(s8.met, false);
  assert.equal(s8.current, 7);
  assert.equal(s8.target, 8);

  // collection complète avec 5 ninjas au grade 5
  const ctxAll = {
    ownedIds: all,
    grades: Object.fromEntries([
      ...all.slice(0, 5).map((id) => [id, 5] as const),
      ...all.slice(5).map((id) => [id, 3] as const),
    ]),
  };
  assert.equal(CODEX_MILESTONES.length, 7);
  let s2 = state;
  for (const x of codexStatus(ctxAll, s2)) {
    if (x.met && !x.claimed) s2 = claimCodex(s2, ctxAll, x.milestone.id);
  }
  const st2 = codexStatus(ctxAll, s2);
  assert.ok(st2.filter((x) => x.met).every((x) => x.claimed));
  assert.ok(st2.filter((x) => !x.met).every((x) => !x.claimed));
  assert.ok(st2.find((x) => x.milestone.id === "c-16")!.met);
  assert.ok(st2.find((x) => x.milestone.id === "c-g5-5")!.met);
});

// --- détail des statistiques --------------------------------------------------

test("détail des stats : statBreakdown décompose grade/éveil/niveau/affinité/talents", () => {
  const kaen = NINJAS.find((n) => n.id === "kaen")!;
  const talents = { atk: 0.1, hp: 0.2, chakra: 0.05, dmg: 0.15 };
  const bd = statBreakdown(kaen, 3, 100, 1, 10, talents);
  assert.equal(bd.base.atk, kaen.atk);
  assert.equal(bd.base.hp, kaen.hp);
  assert.equal(bd.sources.length, 5);
  assert.equal(bd.sources[0].label, "Grade 3★");
  assert.equal(bd.sources[0].mult, gradeMultiplier(3));
  assert.equal(bd.sources[1].mult, awakenMultiplier(1));
  assert.equal(bd.sources[2].mult, levelMultiplier(10));
  assert.equal(bd.sources[3].dmgBonus, affinityBonus(100) - 1);
  assert.equal(bd.sources[4].dmgBonus, 0.15);
  assert.equal(bd.sources[4].atkBonus, 0.1);
  // le total correspond à effectiveNinja
  assert.deepEqual(bd.total, effectiveNinja(kaen, 3, 100, 1, 10, talents));
  // sans bonus : tous les multiplicateurs valent 1, total = base
  const plain = statBreakdown(kaen);
  assert.ok(
    plain.sources.every(
      (s) => s.mult === 1 && s.dmgBonus === 0 && s.atkBonus === 0 && s.hpBonus === 0 && s.chakraBonus === 0
    )
  );
  assert.equal(plain.total.atk, kaen.atk);
  assert.equal(plain.total.hp, kaen.hp);
});

// --- bâtiment Sanctuaire ------------------------------------------------------

test("sanctuaire : 6e bâtiment (niv. 14), bonus de fragments de missions par niveau", () => {
  const s = findBuilding("sanctuaire");
  assert.equal(s.unlockLevel, 14);
  assert.ok(s.levels.length >= 4);
  const fx0 = computeBuildingEffects({});
  assert.equal(fx0.missionFragmentsMultiplier, 1);
  const fx2 = computeBuildingEffects({ sanctuaire: 2 });
  assert.ok(Math.abs(fx2.missionFragmentsMultiplier - 1.3) < 1e-9);
  // les autres effets restent neutres
  assert.equal(fx2.idleExpMultiplier, 1);
  // objectif de montée générique
  const o = buildingObjective(s, 0, 0);
  assert.equal(o.targetLevel, 1);
  assert.equal(o.cost, 1200);
});

// --- passe de saison ----------------------------------------------------------

test("passe de saison : rotation 28 jours, XP = delta d'exp, niveaux réclamables une fois", () => {
  assert.equal(SEASON_LEVELS, 30);
  assert.equal(SEASON_TRACK.length, 30);
  assert.equal(SEASON_TRACK[4].fragments, 10); // niveau 5
  assert.equal(SEASON_TRACK[0].fragments, 0);
  const t0 = SEASON_LAUNCH + 1000;
  const t1 = t0 + SEASON_LENGTH_MS; // saison suivante
  assert.equal(seasonKeyOf(t0), "S0");
  assert.equal(seasonKeyOf(t1), "S1");
  assert.equal(seasonEndsAt(t0), SEASON_LAUNCH + SEASON_LENGTH_MS);

  // snapshot + delta d'exp cumulative
  let st = createSeasonState(t0, 1000);
  assert.equal(seasonXp(st, 1000), 0);
  assert.equal(seasonXp(st, 1500), 500);
  assert.equal(seasonLevelOf(0), 0);
  assert.equal(seasonLevelOf(seasonXpForLevel(3)), 3);
  const prog = seasonProgressOf(seasonXpForLevel(3));
  assert.equal(prog.level, 3);
  assert.equal(prog.current, 0);
  assert.ok(prog.needed > 0);

  // réclamation : niveau atteint, une seule fois
  const cumule = 1000 + seasonXpForLevel(2);
  assert.ok(canClaimSeasonLevel(st, cumule, 2));
  assert.ok(!canClaimSeasonLevel(st, cumule, 3));
  st = claimSeasonLevel(st, cumule, 2);
  assert.ok(st.claimed.includes(2));
  assert.ok(!canClaimSeasonLevel(st, cumule, 2)); // déjà réclamé
  assert.throws(() => claimSeasonLevel(st, cumule, 3)); // pas atteint
  assert.throws(() => claimSeasonLevel(st, 1000, 0)); // invalide
  assert.throws(() => claimSeasonLevel(st, 1000, 31)); // hors piste

  // bascule de saison : reset avec nouveau snapshot
  const next = rollSeason(st, 5000, t1);
  assert.equal(next.seasonKey, "S1");
  assert.equal(next.baseExp, 5000);
  assert.deepEqual(next.claimed, []);
  assert.equal(seasonXp(next, 5200), 200);
  // même saison : état inchangé
  assert.equal(rollSeason(next, 5200, t1 + 1000), next);
});

// --- démantèlement en fragments ---------------------------------------------

test("démantèlement : fragments selon rareté et niveau, interdit si équipé", () => {
  assert.equal(DISMANTLE_FRAGMENTS.commun, 5);
  assert.equal(DISMANTLE_FRAGMENTS.rare, 15);
  assert.equal(DISMANTLE_FRAGMENTS.epique, 40);
  assert.equal(dismantleFragments({ id: "x", name: "x", slot: "arme", rarity: "rare", bonuses: {}, price: 100 } as never, 3), 15 + 6);

  const empty: OwnedEquipment = { owned: [], equipped: { arme: null, artefact: null, tenue: null, talisman: null }, levels: {} };
  const rich = { ...createDefaultState(0), ryo: 100_000 };
  const b = buyItem(rich, empty, "katana-brume"); // rare, auto-équipé à l'achat
  const withLevel = enhanceItem(b.player, b.equipment, "katana-brume"); // +1 niveau
  assert.equal(withLevel.equipment.levels["katana-brume"], 1);

  // démanteler un article équipé est interdit
  assert.throws(() => dismantleItem(withLevel.player, withLevel.equipment, "katana-brume"));

  // équiper/déséquiper conserve les niveaux d'amélioration
  const requipped = equipItem(unequipSlot(withLevel.equipment, "arme"), "katana-brume");
  assert.equal(requipped.levels["katana-brume"], 1);

  // démantèlement : 15 (rare) + 2 x niveau 1 = 17 fragments, article retiré
  const unequipped = unequipSlot(withLevel.equipment, "arme");
  const d = dismantleItem(withLevel.player, unequipped, "katana-brume");
  assert.equal(d.gained, 17);
  assert.equal(d.player.fragments, withLevel.player.fragments + 17);
  assert.ok(!d.equipment.owned.includes("katana-brume"));
  assert.equal(d.equipment.levels["katana-brume"], undefined);
  assert.throws(() => dismantleItem(d.player, d.equipment, "katana-brume")); // plus possédé
  assert.throws(() => dismantleItem(rich, empty, "kunai")); // non possédé
});
