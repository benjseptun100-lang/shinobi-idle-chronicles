import { describe, expect, it } from "vitest";
import {
  STREAK_REWARDS,
  canClaimStreak,
  claimStreak,
  createStreakState,
  rollStreak,
  streakRewardFor,
} from "../lib/streak.ts";
import { dateKeyOf } from "../lib/dailies.ts";

describe("série de connexion", () => {
  const noon = (y: number, m: number, d: number) => new Date(y, m, d, 12, 0, 0).getTime();
  const day0 = noon(2026, 10, 30);
  const day1 = day0 + 86_400_000;
  const day5 = day0 + 5 * 86_400_000;

  it("compte un jour consécutif et remet à zéro après un trou", () => {
    let st = createStreakState(day0);
    expect(st.count).toBe(1);
    expect(st.lastDay).toBe(dateKeyOf(day0));
    expect(rollStreak(st, day0 + 3_600_000).count).toBe(1);
    st = rollStreak(st, day1);
    expect(st.count).toBe(2);
    st = rollStreak(st, day5);
    expect(st.count).toBe(1);
    expect(st.claimedDay).toBeNull();
  });

  it("réclame le bonus une seule fois par jour", () => {
    const st = rollStreak(createStreakState(day0), day1);
    expect(canClaimStreak(st, day1)).toBe(true);
    const claimed = claimStreak(st, day1);
    expect(claimed.claimedDay).toBe(dateKeyOf(day1));
    expect(canClaimStreak(claimed, day1)).toBe(false);
    expect(() => claimStreak(claimed, day1)).toThrow();
  });

  it("cycle de 7 récompenses, jour 7 au sommet puis boucle", () => {
    expect(STREAK_REWARDS).toHaveLength(7);
    const r7 = streakRewardFor(7);
    expect(r7).toMatchObject({ day: 7, exp: 1_000, ryo: 1_500, fragments: 50 });
    expect(streakRewardFor(8).day).toBe(1);
    expect(streakRewardFor(14).day).toBe(7);
  });
});
