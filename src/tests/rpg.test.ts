import { describe, expect, it } from "vitest";
import { createDefaultState } from "../lib/game.ts";
import {
  BUILDINGS,
  NPC_QUESTS,
  buildingObjective,
  claimQuest,
  computeBuildingEffects,
  computeStats,
  createQuestProgress,
  findBuilding,
  findQuest,
  isQuestComplete,
  nextRank,
  questAvailability,
  rankForLevel,
  recordQuestEvent,
  startQuest,
} from "../lib/rpg.ts";

describe("rangs de shinobi", () => {
  it("associe le bon rang au niveau", () => {
    expect(rankForLevel(1).id).toBe("aspirant");
    expect(rankForLevel(5).id).toBe("genin");
    expect(rankForLevel(12).id).toBe("chunin");
    expect(rankForLevel(25).id).toBe("jonin");
    expect(rankForLevel(40).id).toBe("kage");
  });

  it("indique le rang suivant et son palier", () => {
    expect(nextRank(4)?.id).toBe("genin");
    expect(nextRank(45)).toBeNull();
  });
});

describe("statistiques", () => {
  it("augmente avec le niveau et l'équipement", () => {
    const base = computeStats(createDefaultState(0), {
      arme: null, artefact: null, tenue: null, talisman: null,
    });
    const equipped = computeStats(createDefaultState(0), {
      arme: "kunai", artefact: "collier-onde", tenue: null, talisman: null,
    });
    expect(equipped.force).toBe(base.force + 6);
    expect(equipped.chakra).toBe(base.chakra + 25);
    expect(equipped.endurance).toBe(base.endurance + 12);
  });
});

describe("bâtiments du village", () => {
  it("expose cinq bâtiments avec positions et PNJ", () => {
    expect(BUILDINGS).toHaveLength(6);
    for (const b of BUILDINGS) {
      expect(b.position.x).toBeGreaterThanOrEqual(0);
      expect(b.position.x).toBeLessThanOrEqual(100);
      expect(b.npc.name).toBeTruthy();
    }
  });

  it("calcule l'objectif du prochain niveau", () => {
    const dojo = findBuilding("dojo");
    const obj = buildingObjective(dojo, 0, 0);
    expect(obj.targetLevel).toBe(1);
    expect(obj.cost).toBe(250);
    expect(obj.expObjective).toBe(200);
    const next = buildingObjective(dojo, 1, 150);
    expect(next.targetLevel).toBe(2);
    expect(next.cost).toBe(700);
    expect(next.expObjective).toBe(600);
  });

  it("signale le niveau maximum atteint", () => {
    const dojo = findBuilding("dojo");
    const maxLevel = dojo.levels.length - 1;
    expect(buildingObjective(dojo, maxLevel, 0).targetLevel).toBeNull();
  });

  it("agrège les effets de bâtiments", () => {
    const fx = computeBuildingEffects({ dojo: 2, echoppe: 1, bibliotheque: 1 });
    expect(fx.idleExpMultiplier).toBeCloseTo(1.2);
    expect(fx.idleRyoMultiplier).toBeCloseTo(1.08);
    expect(fx.chakraRegenMultiplier).toBeCloseTo(1.15);
    expect(fx.questRewardMultiplier).toBe(1);
    expect(fx.missionFragmentsMultiplier).toBe(1);
    expect(computeBuildingEffects({ sanctuaire: 2 }).missionFragmentsMultiplier).toBeCloseTo(1.3);
  });
});

describe("quêtes PNJ", () => {
  it("verrouille les quêtes par niveau et prérequis", () => {
    const player = createDefaultState(0);
    const quests = createQuestProgress();
    const q6 = findQuest("q6-lame-brume");
    expect(questAvailability(findQuest("q1-premiers-pas"), player, quests).status).toBe("available");
    expect(questAvailability(findQuest("q3-tableau"), player, quests)).toEqual({
      status: "locked",
      reason: "niveau",
    });
    const mid = { ...player, level: 12 };
    expect(questAvailability(q6, mid, quests)).toEqual({ status: "locked", reason: "prerequis" });
  });

  it("suit le cycle accepter -> progresser -> réclamer", () => {
    const q = findQuest("q1-premiers-pas"); // objectif : 150 exp cumulée
    let quests = createQuestProgress();
    const player = createDefaultState(0);

    quests = startQuest(q, quests);
    expect(questAvailability(q, player, quests).status).toBe("active");
    expect(isQuestComplete(q, quests)).toBe(false);

    const step1 = recordQuestEvent(quests, "exp_cumule", 100);
    expect(step1.newlyComplete).toEqual([]);
    expect(isQuestComplete(q, step1.quests)).toBe(false);

    const step2 = recordQuestEvent(step1.quests, "exp_cumule", 60);
    expect(step2.newlyComplete).toEqual([q.id]);
    expect(isQuestComplete(q, step2.quests)).toBe(true);

    const reward = claimQuest(q, step2.quests, 1.2);
    expect(reward.exp).toBe(Math.floor(q.rewards.exp * 1.2));
    expect(reward.quests.completed).toContain(q.id);
    expect(reward.quests.active[q.id]).toBeUndefined();
  });

  it("refuse une double réclamation", () => {
    const q = findQuest("q1-premiers-pas");
    let quests = createQuestProgress();
    quests = startQuest(q, quests);
    const { quests: done } = recordQuestEvent(quests, "exp_cumule", 500);
    const first = claimQuest(q, done);
    expect(() => claimQuest(q, first.quests)).toThrow();
  });

  it("couvre une plage de niveaux croissante", () => {
    const levels = NPC_QUESTS.map((q) => q.unlockLevel);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
    expect(NPC_QUESTS.length).toBeGreaterThanOrEqual(6);
  });
});
