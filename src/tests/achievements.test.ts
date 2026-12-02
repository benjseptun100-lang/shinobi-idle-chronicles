import { describe, expect, it } from "vitest";
import { NINJAS, createDefaultState } from "../lib/game.ts";
import {
  ACHIEVEMENTS,
  claimAchievement,
  createAchievementsState,
  evaluateAchievements,
  type AchievementContext,
} from "../lib/achievements.ts";
import { createQuestProgress } from "../lib/rpg.ts";

function ctxWith(patch: Partial<AchievementContext> = {}): AchievementContext {
  return {
    player: createDefaultState(0),
    counters: createQuestProgress().counters,
    missionsCleared: 0,
    miniGames: {},
    guild: null,
    vipActive: false,
    eventHistory: {},
    ...patch,
  };
}

describe("succès", () => {
  it("évalue et débloque selon le contexte, de façon idempotente", () => {
    const ssr = NINJAS.find((n) => n.rarity === "SSR");
    if (!ssr) throw new Error("SSR manquant");
    const player = {
      ...createDefaultState(0),
      level: 5,
      ryo: 10_000,
      ninjas: [ssr.id],
      team: [ssr.id],
      ninjaGrades: { [ssr.id]: 5 },
      ninjaAwakenings: { [ssr.id]: 3 },
    };
    const ctx = ctxWith({
      player,
      counters: { ...createQuestProgress().counters, invocations: 20 },
      miniGames: { reflexe: 250 },
      guild: { guildId: "g1", contribution: 0, joinedAt: 0 },
      vipActive: true,
    });
    const st = evaluateAchievements(ctx, createAchievementsState());
    for (const id of ["level-5", "first-ninja", "first-ssr", "star-5", "transcendent", "invoker-20", "gamer", "rich-10k", "guildie", "vip"]) {
      expect(st.unlocked).toContain(id);
    }
    const again = evaluateAchievements(ctx, st);
    expect([...again.unlocked].sort()).toEqual([...st.unlocked].sort());
  });

  it("réclame une récompense une seule fois", () => {
    const ctx = ctxWith({ player: { ...createDefaultState(0), level: 5 } });
    const st = evaluateAchievements(ctx, createAchievementsState());
    expect(st.unlocked).toContain("level-5");
    expect(() => claimAchievement(st, "first-ninja")).toThrow();
    const c = claimAchievement(st, "level-5");
    expect(c.claimed).toContain("level-5");
    expect(() => claimAchievement(c, "level-5")).toThrow();
    expect(() => claimAchievement(st, "inconnu")).toThrow();
    expect(ACHIEVEMENTS.length).toBeGreaterThanOrEqual(12);
  });

  it("débloque le succès de collection des huit événements", () => {
    const history = {
      "evt-brasier": 1,
      "evt-fortune": 1,
      "evt-tempete": 1,
      "evt-festival": 1,
      "evt-givre": 1,
      "evt-aube": 1,
      "evt-ombre": 1,
      "evt-dragon": 1,
    };
    const st = evaluateAchievements(ctxWith({ eventHistory: history }), createAchievementsState());
    expect(st.unlocked).toContain("event-collector");
    const partial = { ...history };
    delete partial["evt-dragon"];
    expect(
      evaluateAchievements(ctxWith({ eventHistory: partial }), createAchievementsState()).unlocked
    ).not.toContain("event-collector");
  });

  it("débloque les succès liés aux événements hebdomadaires", () => {
    const base = createQuestProgress().counters;
    expect(evaluateAchievements(ctxWith({ counters: base }), createAchievementsState()).unlocked).not.toContain("event-first");
    expect(
      evaluateAchievements(ctxWith({ counters: { ...base, objectifs_evenement: 1 } }), createAchievementsState()).unlocked
    ).toContain("event-first");
    expect(
      evaluateAchievements(ctxWith({ counters: { ...base, objectifs_evenement: 5 } }), createAchievementsState()).unlocked
    ).toContain("event-regular");
    expect(
      evaluateAchievements(ctxWith({ counters: { ...base, convergences: 1 } }), createAchievementsState()).unlocked
    ).toContain("convergence");
  });
});
