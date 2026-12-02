import { describe, expect, it } from "vitest";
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
} from "../lib/season.ts";

describe("passe de saison", () => {
  const t0 = SEASON_LAUNCH + 1000;
  const t1 = t0 + SEASON_LENGTH_MS;

  it("définit une piste de 30 niveaux et des saisons de 28 jours", () => {
    expect(SEASON_LEVELS).toBe(30);
    expect(SEASON_TRACK).toHaveLength(30);
    expect(SEASON_TRACK[4].fragments).toBe(10);
    expect(seasonKeyOf(t0)).toBe("S0");
    expect(seasonKeyOf(t1)).toBe("S1");
    expect(seasonEndsAt(t0)).toBe(SEASON_LAUNCH + SEASON_LENGTH_MS);
  });

  it("calcule l'XP de saison comme delta d'exp cumulative et les niveaux", () => {
    const st = createSeasonState(t0, 1000);
    expect(seasonXp(st, 1000)).toBe(0);
    expect(seasonXp(st, 1500)).toBe(500);
    expect(seasonLevelOf(0)).toBe(0);
    expect(seasonLevelOf(seasonXpForLevel(3))).toBe(3);
    expect(seasonProgressOf(seasonXpForLevel(3))).toMatchObject({ level: 3, current: 0 });
  });

  it("réclame chaque niveau une fois et repart à zéro à la saison suivante", () => {
    let st = createSeasonState(t0, 1000);
    const cumule = 1000 + seasonXpForLevel(2);
    expect(canClaimSeasonLevel(st, cumule, 2)).toBe(true);
    expect(canClaimSeasonLevel(st, cumule, 3)).toBe(false);
    st = claimSeasonLevel(st, cumule, 2);
    expect(st.claimed).toContain(2);
    expect(canClaimSeasonLevel(st, cumule, 2)).toBe(false);
    expect(() => claimSeasonLevel(st, cumule, 3)).toThrow();
    expect(() => claimSeasonLevel(st, 1000, 0)).toThrow();
    expect(() => claimSeasonLevel(st, 1000, 31)).toThrow();

    const next = rollSeason(st, 5000, t1);
    expect(next).toMatchObject({ seasonKey: "S1", baseExp: 5000, claimed: [] });
    expect(seasonXp(next, 5200)).toBe(200);
    expect(rollSeason(next, 5200, t1 + 1000)).toBe(next);
  });
});
