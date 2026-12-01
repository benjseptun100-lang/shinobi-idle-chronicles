import { describe, expect, it } from "vitest";
import {
  ENIGME_POOL,
  ENIGME_ROUNDS,
  MINI_GAMES,
  enigmeReward,
  miniGameReward,
} from "../lib/mini-games.ts";
import { createDefaultState } from "../lib/game.ts";

describe("mini-jeu Énigme du Sage", () => {
  const p = { ...createDefaultState(0), level: 1 };

  it("est le 6e mini-jeu avec une banque de questions valide", () => {
    expect(MINI_GAMES).toHaveLength(6);
    expect(MINI_GAMES[5].id).toBe("enigme");
    expect(ENIGME_ROUNDS).toBe(5);
    expect(ENIGME_POOL.length).toBeGreaterThanOrEqual(ENIGME_ROUNDS);
    for (const q of ENIGME_POOL) {
      expect(q.answers.length).toBeGreaterThanOrEqual(3);
      expect(q.correct).toBeGreaterThanOrEqual(0);
      expect(q.correct).toBeLessThan(q.answers.length);
    }
  });

  it("récompense selon le nombre de bonnes réponses", () => {
    const win = enigmeReward(p, 5, 5);
    expect(win.success).toBe(true);
    expect(win.exp).toBeGreaterThan(0);
    expect(win.ryo).toBeGreaterThan(0);
    const mid = enigmeReward(p, 3, 5);
    expect(mid.success).toBe(true);
    const fail = enigmeReward(p, 1, 5);
    expect(fail.success).toBe(false);
    expect(fail.exp).toBe(0);
    expect(fail.ryo).toBeGreaterThanOrEqual(5);
    expect(miniGameReward(p, "enigme", 4, 5).success).toBe(true);
    expect(miniGameReward(p, "enigme", 0, 0)).toEqual({ exp: 0, ryo: 0, success: false });
  });
});
