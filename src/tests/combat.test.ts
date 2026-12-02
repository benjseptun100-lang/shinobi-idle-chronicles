import { describe, expect, it } from "vitest";
import {
  GACHA,
  NINJAS,
  addFragments,
  createDefaultState,
  multiPullCost,
  pullMultiGacha,
} from "../lib/game.ts";
import {
  AFFINITY_ADVANTAGE,
  AFFINITY_DISADVANTAGE,
  MISSIONS,
  affinityMultiplier,
  createCombat,
  findMission,
  missionRewards,
  resolveTurn,
} from "../lib/combat.ts";

describe("catalogue de ninjas", () => {
  it("contient 16 ninjas aux identifiants uniques", () => {
    expect(NINJAS).toHaveLength(16);
    expect(new Set(NINJAS.map((n) => n.id)).size).toBe(16);
  });

  it("équilibre les raretés : 7 SSR et 9 SR", () => {
    expect(NINJAS.filter((n) => n.rarity === "SSR")).toHaveLength(7);
    expect(NINJAS.filter((n) => n.rarity === "SR")).toHaveLength(9);
  });
});

describe("invocation multiple", () => {
  it("applique la remise de 10 % sur dix tirages", () => {
    expect(multiPullCost()).toBe(4500);
    expect(multiPullCost()).toBeLessThan(GACHA.COST * 10);
  });

  it("garantit au moins un ninja même avec des tirages tous perdus", () => {
    const state = { ...createDefaultState(0), ryo: 10_000 };
    const r = pullMultiGacha(state, 10, () => 0.99);
    expect(r.outcomes).toHaveLength(10);
    expect(r.outcomes.some((o) => o.kind === "ninja")).toBe(true);
    expect(r.state.ryo).toBe(10_000 - 4500);
  });

  it("refuse l'invocation multiple sans ryō", () => {
    expect(() => pullMultiGacha(createDefaultState(0), 10, () => 0.99)).toThrow();
  });

  it("ajoute des fragments sans jamais descendre sous zéro", () => {
    const s = createDefaultState(0);
    expect(addFragments(s, 40).fragments).toBe(40);
    expect(addFragments(s, -10).fragments).toBe(0);
  });
});

describe("affinités élémentaires", () => {
  it("suit le cycle feu > vent > terre > foudre > eau > feu", () => {
    expect(affinityMultiplier("feu", "vent")).toBe(AFFINITY_ADVANTAGE);
    expect(affinityMultiplier("vent", "terre")).toBe(AFFINITY_ADVANTAGE);
    expect(affinityMultiplier("terre", "foudre")).toBe(AFFINITY_ADVANTAGE);
    expect(affinityMultiplier("foudre", "eau")).toBe(AFFINITY_ADVANTAGE);
    expect(affinityMultiplier("eau", "feu")).toBe(AFFINITY_ADVANTAGE);
    expect(affinityMultiplier("vent", "feu")).toBe(AFFINITY_DISADVANTAGE);
    expect(affinityMultiplier("feu", "feu")).toBe(1);
    expect(affinityMultiplier(null, "feu")).toBe(1);
  });
});

describe("missions de combat", () => {
  it("propose 10 missions d'histoire rang D à S puis 3 épreuves du Kage à déverrouillage croissant", () => {
    expect(MISSIONS).toHaveLength(13);
    expect(findMission("m10-kage").rank).toBe("S");
    expect(findMission("m10-kage").unlockLevel).toBe(34);
    const levels = MISSIONS.map((m) => m.unlockLevel);
    for (let i = 1; i < levels.length; i++) {
      expect(levels[i]).toBeGreaterThan(levels[i - 1]);
    }
  });

  it("double les récompenses à la première victoire", () => {
    const m = findMission("m3-escorte");
    const first = missionRewards(m, [], 1);
    expect(first.firstClear).toBe(true);
    expect(first.exp).toBe(m.rewards.exp * 2);
    const again = missionRewards(m, [m.id], 1);
    expect(again.firstClear).toBe(false);
    expect(again.exp).toBe(m.rewards.exp);
  });
});

describe("combat tour par tour", () => {
  const mission = findMission("m1-patrouille");
  const stats = { force: 30, agilite: 25, chakra: 40, endurance: 28 };

  it("applique le jutsu du ninja de tête en consommant du chakra", () => {
    const combat = createCombat({
      mission,
      playerLevel: 5,
      stats,
      lead: {
        name: "Kaen",
        element: "feu",
        jutsu: { name: "Immolation du Phénix", multiplier: 2.6, chakraCost: 45 },
      },
    });
    const turn = resolveTurn(combat, "jutsu", () => 0.5);
    expect(turn.jutsuUsed).toBe(true);
    expect(turn.state.player.chakra).toBe(combat.player.chakra - 45);
    expect(turn.playerDamage).toBe(Math.floor(combat.player.atk * 2.6));
  });

  it("rabat le jutsu en attaque simple sans chakra", () => {
    const combat = createCombat({ mission, playerLevel: 5, stats, lead: null });
    const drained = { ...combat, player: { ...combat.player, chakra: 0 } };
    const turn = resolveTurn(drained, "jutsu", () => 0.5);
    expect(turn.jutsuUsed).toBe(false);
  });

  it("fait de la concentration une régénération avec garde", () => {
    const combat = createCombat({ mission, playerLevel: 2, stats, lead: null });
    const drained = { ...combat, player: { ...combat.player, chakra: 0 } };
    const turn = resolveTurn(drained, "concentration", () => 0.5);
    expect(turn.state.player.chakra).toBeGreaterThan(0);
    expect(turn.enemyDamage).toBeLessThanOrEqual(Math.floor(combat.enemy.atk / 2));
  });

  it("termine par une victoire quand l'ennemi tombe", () => {
    let combat = createCombat({
      mission,
      playerLevel: 40,
      stats: { force: 400, agilite: 100, chakra: 300, endurance: 400 },
      lead: null,
    });
    let guard = 0;
    while (combat.status === "active" && guard < 100) {
      combat = resolveTurn(combat, "attaque", () => 1).state;
      guard += 1;
    }
    expect(combat.status).toBe("victory");
    expect(combat.enemy.hp).toBe(0);
  });
});
