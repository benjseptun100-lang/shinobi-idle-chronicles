import { describe, expect, it } from "vitest";
import { createDefaultState } from "../lib/game.ts";
import {
  MINI_GAMES,
  PONT_ROUNDS,
  REFLEXE_SUCCESS_MS,
  SCEAU_MIN_LENGTH,
  difficultyBonus,
  miniGameReward,
  paradeReward,
  pontReward,
  reflexeReward,
  sceauReward,
  shurikenReward,
  updateBestScore,
} from "../lib/mini-games.ts";

const PLAYER = createDefaultState(0);

describe("catalogue", () => {
  it("définit six mini-jeux", () => {
    expect(MINI_GAMES.map((m) => m.id)).toEqual([
      "reflexe",
      "sceau",
      "shuriken",
      "parade",
      "pont",
      "enigme",
    ]);
  });
});

describe("réflexe", () => {
  it("réussit sous 400 ms et paie plus vite qu'on est rapide", () => {
    const fast = reflexeReward(PLAYER, 120);
    const slow = reflexeReward(PLAYER, 380);
    expect(fast.success).toBe(true);
    expect(fast.ryo).toBeGreaterThan(slow.ryo);
    expect(reflexeReward(PLAYER, REFLEXE_SUCCESS_MS + 1).success).toBe(false);
  });

  it("consolide les tentatives invalides", () => {
    expect(reflexeReward(PLAYER, 0).ryo).toBe(0);
    expect(reflexeReward(PLAYER, -50).success).toBe(false);
  });
});

describe("sceau du parchemin", () => {
  it("exige une séquence d'au moins 3 signes", () => {
    expect(sceauReward(PLAYER, 2).exp).toBe(0);
    const r = sceauReward(PLAYER, 4);
    expect(r.success).toBe(true);
    expect(r.exp).toBe(Math.floor(25 * 4 * difficultyBonus(PLAYER)));
  });
});

describe("lancer de shuriken", () => {
  it("pénalise les manquées du double", () => {
    const clean = shurikenReward(PLAYER, 10, 0);
    const sloppy = shurikenReward(PLAYER, 10, 3);
    expect(clean.exp).toBeGreaterThan(sloppy.exp);
    expect(shurikenReward(PLAYER, 0, 5).success).toBe(false);
    expect(clean.success).toBe(true);
  });
});

describe("parade du sabre", () => {
  it("récompense la précision et sanctionne sous 50 %", () => {
    const good = paradeReward(PLAYER, 8, 2);
    expect(good.success).toBe(true);
    const bad = paradeReward(PLAYER, 2, 5);
    expect(bad.exp).toBe(0);
    expect(paradeReward(PLAYER, 0, 0).ryo).toBe(0);
  });
});

describe("récompense générique", () => {
  it("délègue au bon calcul selon le jeu", () => {
    expect(miniGameReward(PLAYER, "reflexe", 150)).toEqual(reflexeReward(PLAYER, 150));
    expect(miniGameReward(PLAYER, "sceau", 5)).toEqual(sceauReward(PLAYER, 5));
    expect(miniGameReward(PLAYER, "shuriken", 6, 1)).toEqual(shurikenReward(PLAYER, 6, 1));
    expect(miniGameReward(PLAYER, "parade", 6, 4)).toEqual(paradeReward(PLAYER, 6, 4));
  });
});

describe("records", () => {
  it("garde le meilleur score, plus bas pour le Réflexe", () => {
    let { best, isRecord } = updateBestScore({}, "reflexe", 300);
    expect(isRecord).toBe(true);
    ({ best, isRecord } = updateBestScore(best, "reflexe", 250));
    expect(isRecord).toBe(true);
    expect(best.reflexe).toBe(250);
    ({ best, isRecord } = updateBestScore(best, "reflexe", 320));
    expect(isRecord).toBe(false);
    expect(best.reflexe).toBe(250);
  });

  it("garde le plus haut score pour les autres jeux", () => {
    let { best, isRecord } = updateBestScore({}, "shuriken", 10);
    ({ best, isRecord } = updateBestScore(best, "shuriken", 15));
    expect(isRecord).toBe(true);
    expect(best.shuriken).toBe(15);
    ({ best, isRecord } = updateBestScore(best, "shuriken", 9));
    expect(isRecord).toBe(false);
    expect(best.shuriken).toBe(15);
  });
});

describe("pont de corde", () => {
  it("récompense selon la précision sur 5 essais", () => {
    const fail = pontReward(PLAYER, 1, PONT_ROUNDS);
    expect(fail.success).toBe(false);
    expect(fail.ryo).toBeGreaterThanOrEqual(5);
    const win = pontReward(PLAYER, 4, PONT_ROUNDS);
    expect(win.success).toBe(true);
    expect(win.exp).toBeGreaterThan(0);
    expect(win.ryo).toBeGreaterThan(0);
    expect(miniGameReward(PLAYER, "pont", 4, PONT_ROUNDS).success).toBe(true);
    expect(miniGameReward(PLAYER, "pont", 0, 0).success).toBe(false);
  });
});
