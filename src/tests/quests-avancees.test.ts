import { describe, expect, it } from "vitest";
import {
  NPC_QUESTS,
  claimQuest,
  createQuestProgress,
  findQuest,
  questRewardPreview,
} from "../lib/rpg.ts";

describe("quêtes PNJ avancées", () => {
  it("q11-q14 chaînées, niveaux 24 à 30 croissants", () => {
    expect(NPC_QUESTS.length).toBe(14);
    const q11 = findQuest("q11-ligue-ombres");
    const q14 = findQuest("q14-voie-kage");
    expect(q11.unlockLevel).toBe(24);
    expect(q11.requires).toBe("q10-serment-kage");
    expect(findQuest("q12-forge-legendes").unlockLevel).toBe(26);
    expect(findQuest("q13-duel-anbu").unlockLevel).toBe(28);
    expect(q14.unlockLevel).toBe(30);
    expect(q14.rewards.fragments).toBe(200);
    expect(q14.rewards.itemId).toBe("talisman-kage");
    const levels = NPC_QUESTS.map((q) => q.unlockLevel);
    expect(levels).toEqual([...levels].sort((a, b) => a - b));
  });

  it("les récompenses en fragments suivent le multiplicateur", () => {
    const q14 = findQuest("q14-voie-kage");
    const quests = {
      ...createQuestProgress(),
      active: { "q14-voie-kage": 12 },
      counters: { exp_cumule: 0, victoires: 0, invocations: 0, mini_jeux: 12 },
    };
    const r = claimQuest(q14, quests, 1);
    expect(r.fragments).toBe(200);
    expect(r.itemId).toBe("talisman-kage");
    expect(claimQuest(q14, quests, 1.2).fragments).toBe(240);
    expect(questRewardPreview(findQuest("q11-ligue-ombres"), 1).fragments).toBe(60);
    expect(questRewardPreview(findQuest("q10-serment-kage"), 1).fragments).toBe(0);
  });
});
