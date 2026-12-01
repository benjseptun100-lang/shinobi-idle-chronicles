import { describe, expect, it } from "vitest";
import {
  GUILD_QUEST_POOL,
  claimGuildQuest,
  createGuildQuestState,
  guildQuestFor,
  guildQuestProgress,
  rollGuildQuest,
  weekKeyOf,
} from "../lib/guild-quest.ts";

describe("quête de guilde hebdomadaire", () => {
  const t = Date.now();
  const key = weekKeyOf(t);

  it("calcule une clé de semaine ISO et une rotation déterministe", () => {
    expect(key).toMatch(/^\d{4}-W\d{2}$/);
    const q = guildQuestFor(t);
    expect(GUILD_QUEST_POOL).toContain(q);
    expect(guildQuestFor(t).id).toBe(q.id);
  });

  it("progresse depuis le snapshot et réclame une fois par semaine", () => {
    const membership = { guildId: "g1", contribution: 100, joinedAt: 0 };
    const q = guildQuestFor(t);
    const prev = createGuildQuestState(t - 8 * 86_400_000);
    const st = rollGuildQuest(prev, membership, t);
    expect(st.weekKey).toBe(key);
    expect(st.baseContribution).toBe(100);
    expect(st.claimed).toBe(false);
    expect(guildQuestProgress(q, st, membership)).toBe(0);
    const full = { ...membership, contribution: 100 + q.amount + 10 };
    expect(guildQuestProgress(q, st, full)).toBe(q.amount);
    expect(() => claimGuildQuest(q, st, membership, t)).toThrow();
    expect(() => claimGuildQuest(q, st, null, t)).toThrow();
    const c = claimGuildQuest(q, st, { ...membership, contribution: 100 + q.amount }, t);
    expect(c.claimed).toBe(true);
    expect(() => claimGuildQuest(q, c, full, t)).toThrow();
    const next = rollGuildQuest(c, full, t + 8 * 86_400_000);
    expect(next.weekKey).not.toBe(key);
    expect(next.claimed).toBe(false);
  });
});
