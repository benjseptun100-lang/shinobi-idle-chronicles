import { describe, expect, it } from "vitest";
import {
  affinityBonus,
  awakenMultiplier,
  effectiveNinja,
  gradeMultiplier,
  levelMultiplier,
  statBreakdown,
} from "../lib/ninja-progression.ts";
import { NINJAS } from "../lib/game.ts";

describe("détail des statistiques", () => {
  const kaen = NINJAS.find((n) => n.id === "kaen")!;

  it("décompose chaque source et reste cohérent avec effectiveNinja", () => {
    const talents = { atk: 0.1, hp: 0.2, chakra: 0.05, dmg: 0.15 };
    const bd = statBreakdown(kaen, 3, 100, 1, 10, talents);
    expect(bd.base).toEqual({ atk: kaen.atk, hp: kaen.hp, chakraMax: kaen.chakraMax });
    expect(bd.sources).toHaveLength(5);
    expect(bd.sources[0].mult).toBe(gradeMultiplier(3));
    expect(bd.sources[1].mult).toBe(awakenMultiplier(1));
    expect(bd.sources[2].mult).toBe(levelMultiplier(10));
    expect(bd.sources[3].dmgBonus).toBe(affinityBonus(100) - 1);
    expect(bd.sources[4]).toMatchObject({ dmgBonus: 0.15, atkBonus: 0.1, hpBonus: 0.2, chakraBonus: 0.05 });
    expect(bd.total).toEqual(effectiveNinja(kaen, 3, 100, 1, 10, talents));
  });

  it("sans bonus, multiplicateurs à 1 et total = base", () => {
    const plain = statBreakdown(kaen);
    expect(
      plain.sources.every(
        (s) =>
          s.mult === 1 &&
          s.dmgBonus === 0 &&
          s.atkBonus === 0 &&
          s.hpBonus === 0 &&
          s.chakraBonus === 0
      )
    ).toBe(true);
    expect(plain.total.atk).toBe(kaen.atk);
    expect(plain.total.hp).toBe(kaen.hp);
  });
});
