import { describe, expect, it } from "vitest";
import {
  DAILY_POOL,
  claimDaily,
  createDailiesState,
  dailyProgress,
  dailyQuestsFor,
  dateKeyOf,
  rollDailies,
} from "../lib/dailies.ts";

describe("quêtes quotidiennes", () => {
  const day1 = new Date("2026-11-30T10:00:00").getTime();
  const day2 = day1 + 86_400_000;

  it("tire 3 quêtes distinctes, déterministes pour une date", () => {
    const a = dailyQuestsFor(day1).map((q) => q.id);
    expect(a).toEqual(dailyQuestsFor(day1).map((q) => q.id));
    expect(a).toHaveLength(3);
    expect(new Set(a).size).toBe(3);
    for (const id of a) expect(DAILY_POOL.some((q) => q.id === id)).toBe(true);
    expect(dateKeyOf(day1)).toBe("2026-11-30");
  });

  it("progresse depuis le snapshot du jour et réclame une seule fois", () => {
    const q = dailyQuestsFor(day1)[0];
    const base = { exp_cumule: 100, victoires: 0, invocations: 0, mini_jeux: 0 };
    const d = rollDailies(createDailiesState(day1 - 86_400_000), base, day1);
    expect(d.base[q.counter]).toBe(base[q.counter]);
    const mid = { ...base, [q.counter]: base[q.counter] + Math.floor(q.amount / 2) };
    expect(dailyProgress(q, d, mid)).toBe(Math.floor(q.amount / 2));
    const full = { ...base, [q.counter]: base[q.counter] + q.amount + 10 };
    expect(dailyProgress(q, d, full)).toBe(q.amount);
    expect(() => claimDaily(q, d, mid, day1)).toThrow();
    const claimed = claimDaily(q, d, full, day1);
    expect(claimed.claimed).toContain(q.id);
    expect(() => claimDaily(q, claimed, full, day1)).toThrow();
    const next = rollDailies(claimed, full, day2);
    expect(next.dateKey).toBe(dateKeyOf(day2));
    expect(next.claimed).toEqual([]);
    expect(next.base[q.counter]).toBe(full[q.counter]);
  });
});
