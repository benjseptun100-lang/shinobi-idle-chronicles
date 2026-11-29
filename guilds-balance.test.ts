import { describe, expect, it } from "vitest";
import {
  GUILD_BONUS_MAX,
  GUILD_MAX_MEMBERS,
  SAMPLE_GUILDS,
  addContribution,
  guildBonus,
  guildTotalContribution,
  joinGuild,
  leaderboard,
  memberRank,
  CONTRIBUTION_PER_QUEST,
} from "../lib/guilds.ts";
import {
  balanceReport,
  contentCompletion,
  cumulativeExpForLevel,
  expectedPullsForSSR,
  pullsPerFragmentSR,
} from "../lib/balance.ts";
import { createDefaultState, GACHA, NINJAS } from "../lib/game.ts";
import { NPC_QUESTS } from "../lib/rpg.ts";

describe("guildes", () => {
  it("cree une adhésion avec contribution nulle", () => {
    const m = joinGuild(SAMPLE_GUILDS, "sept-eclairs", "Benji", 1000);
    expect(m).toEqual({ guildId: "sept-eclairs", contribution: 0, joinedAt: 1000 });
  });

  it("refuse une guilde inconnue ou complète", () => {
    expect(() => joinGuild(SAMPLE_GUILDS, "inconnue", "Benji")).toThrow();
    const full = {
      ...SAMPLE_GUILDS[0],
      members: Array.from({ length: GUILD_MAX_MEMBERS }, (_, i) => ({
        pseudo: `m${i}`,
        level: 10,
        contribution: 0,
      })),
    };
    expect(() => joinGuild([full], full.id, "Benji")).toThrow();
  });

  it("accumule les contributions", () => {
    let m = joinGuild(SAMPLE_GUILDS, "feu-cendre", "Benji");
    m = addContribution(m, CONTRIBUTION_PER_QUEST);
    m = addContribution(m, CONTRIBUTION_PER_QUEST);
    expect(m.contribution).toBe(2 * CONTRIBUTION_PER_QUEST);
    expect(addContribution(m, -50).contribution).toBe(m.contribution);
  });

  it("plafonne le bonus de guilde à 10 %", () => {
    expect(guildBonus(SAMPLE_GUILDS[0])).toBeCloseTo(0.03);
    const big = {
      ...SAMPLE_GUILDS[0],
      members: Array.from({ length: 50 }, (_, i) => ({
        pseudo: `m${i}`,
        level: 10,
        contribution: 0,
      })),
    };
    expect(guildBonus(big)).toBe(GUILD_BONUS_MAX);
  });

  it("classe les guildes par contribution totale", () => {
    const ranked = leaderboard(SAMPLE_GUILDS);
    expect(ranked[0].id).toBe("feu-cendre");
    expect(guildTotalContribution(ranked[0])).toBeGreaterThanOrEqual(
      guildTotalContribution(ranked[1])
    );
    expect(memberRank(SAMPLE_GUILDS[1], "Suzume")).toBe(0);
  });
});

describe("équibrage", () => {
  it("borne l'espérance SSR entre 20 tirages et la pitié", () => {
    const e = expectedPullsForSSR();
    expect(e).toBeGreaterThan(20);
    expect(e).toBeLessThanOrEqual(GACHA.PITY_LIMIT);
  });

  it("convertit 10 échecs en un SR par fragments", () => {
    expect(pullsPerFragmentSR()).toBe(
      GACHA.FRAGMENTS_PER_PULL / GACHA.FRAGMENTS_PER_MISS
    );
  });

  it("calcule l'exp cumulée pour un niveau donné", () => {
    expect(cumulativeExpForLevel(2)).toBe(60); // 50 + 70
    expect(cumulativeExpForLevel(5)).toBeGreaterThan(cumulativeExpForLevel(2));
  });

  it("produit un rapport d'équilibrage sans incohérence", () => {
    const report = balanceReport();
    expect(report.warnings).toEqual([]);
    expect(report.questCount).toBe(NPC_QUESTS.length);
    expect(report.rankCount).toBe(6);
    expect(report.fullVillageCost).toBeGreaterThan(0);
  });

  it("mesure la complétion du contenu", () => {
    const fresh = createDefaultState(0);
    expect(contentCompletion(fresh)).toBe(0);
    const collector = { ...fresh, ninjas: NINJAS.map((n) => n.id) };
    expect(contentCompletion(collector)).toBe(1);
  });
});
