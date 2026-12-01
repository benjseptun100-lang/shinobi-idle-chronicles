import { describe, expect, it } from "vitest";
import {
  GACHA,
  addRyo,
  baseIdleRates,
  computeChakraRegen,
  computeDamage,
  computeIdleGains,
  createDefaultState,
  expForLevel,
  featuredSSR,
  findNinja,
  gainExp,
  migrateState,
  pullGacha,
} from "../lib/game.ts";

const NEVER = () => 0;

describe("progression", () => {
  it("part du niveau 1 avec l'état par défaut", () => {
    const s = createDefaultState(0);
    expect(s.level).toBe(1);
    expect(s.exp).toBe(0);
    expect(s.team).toEqual([]);
  });

  it("monte de niveau quand l'exp cumulée dépasse le palier", () => {
    const s = createDefaultState(0);
    const { state, levelsGained } = gainExp(s, expForLevel(1) + 5);
    expect(levelsGained).toBe(1);
    expect(state.level).toBe(2);
    expect(state.exp).toBe(5);
  });

  it("gère les montées de niveau en cascade", () => {
    const s = { ...createDefaultState(0), level: 1, exp: 0 };
    const total = expForLevel(1) + expForLevel(2) + 3;
    const { state, levelsGained } = gainExp(s, total);
    expect(levelsGained).toBe(2);
    expect(state.level).toBe(3);
    expect(state.exp).toBe(3);
  });

  it("ajoute et retire des ryō sans passer sous zéro", () => {
    let s = addRyo(createDefaultState(0), 250);
    expect(s.ryo).toBe(550);
    s = addRyo(s, -10_000);
    expect(s.ryo).toBe(0);
  });
});

describe("invocations (gacha)", () => {
  it("refuse une invocation sans ryō suffisants", () => {
    const s = { ...createDefaultState(0), ryo: GACHA.COST - 1 };
    expect(() => pullGacha(s, NEVER)).toThrow();
  });

  it("donne un SSR garanti à la limite de pitié", () => {
    let s = { ...createDefaultState(0), ryo: 1_000_000, pity: GACHA.PITY_LIMIT - 1 };
    const result = pullGacha(s, NEVER);
    expect(result.outcome.kind).toBe("ninja");
    if (result.outcome.kind === "ninja") {
      expect(result.outcome.ninja.rarity).toBe("SSR");
    }
    expect(result.state.pity).toBe(0);
  });

  it("distribue des fragments quand aucun ninja ne sort", () => {
    let s = { ...createDefaultState(0), ryo: 1_000_000, pity: 0 };
    // roll dans [SSR_RATE, 1) mais sous la limite de consolation :
    // rng() = 0.5 tombe au-delà de SR, sans atteindre 100 fragments.
    const result = pullGacha(s, () => 0.999);
    expect(result.outcome.kind).toBe("fragment");
    expect(result.state.fragments).toBe(GACHA.FRAGMENTS_PER_MISS);
  });

  it("octroie un SR garanti à 100 fragments", () => {
    let s = {
      ...createDefaultState(0),
      ryo: 1_000_000,
      fragments: GACHA.FRAGMENTS_PER_PULL - GACHA.FRAGMENTS_PER_MISS,
    };
    const result = pullGacha(s, () => 0.999);
    expect(result.outcome.kind).toBe("ninja");
    if (result.outcome.kind === "ninja") {
      expect(result.outcome.ninja.rarity).toBe("SR");
    }
    expect(result.state.fragments).toBeLessThan(GACHA.FRAGMENTS_PER_PULL);
  });

  it("ajoute un nouveau ninja à la collection et à l'équipe", () => {
    const s = { ...createDefaultState(0), ryo: 1_000_000 };
    const result = pullGacha(s, NEVER);
    if (result.outcome.kind === "ninja") {
      expect(result.state.ninjas).toContain(result.outcome.ninja.id);
      expect(result.state.team).toContain(result.outcome.ninja.id);
      expect(result.outcome.isNew).toBe(true);
    }
  });
});

describe("bannière à taux up", () => {
  it("fait tourner la vedette SSR chaque semaine", () => {
    const week = 7 * 24 * 3_600_000;
    expect(featuredSSR(0).rarity).toBe("SSR");
    expect(featuredSSR(0).id).toBe(featuredSSR(0).id);
    expect(featuredSSR(week).id).not.toBe(featuredSSR(0).id);
  });

  it("garantit la vedette à la pitié en mode bannière", () => {
    const feat = featuredSSR();
    const s = { ...createDefaultState(0), ryo: 1_000_000, pity: GACHA.PITY_LIMIT - 1 };
    const r = pullGacha(s, () => 0.999, true);
    expect(r.outcome.kind).toBe("ninja");
    if (r.outcome.kind === "ninja") {
      expect(r.outcome.ninja.rarity).toBe("SSR");
      expect(r.outcome.ninja.id).toBe(feat.id);
    }
    expect(r.state.pity).toBe(0);
  });

  it("convertit un doublon en fragments d'invocation", () => {
    const feat = featuredSSR();
    const owned = {
      ...createDefaultState(0),
      ryo: 1_000_000,
      ninjas: [feat.id],
      team: [feat.id],
    };
    const r = pullGacha(owned, () => 0.01, true);
    if (r.outcome.kind === "ninja") {
      expect(r.outcome.isNew).toBe(false);
      expect(r.outcome.ninja.id).toBe(feat.id);
    }
    expect(r.state.fragments).toBe(GACHA.DUPLICATE_FRAGMENTS.SSR);
    expect(r.state.ninjas).toHaveLength(1);
  });
});

describe("combat", () => {
  it("utilise le jutsu quand le chakra suffit", () => {
    const { damage, chakraUsed, jutsuUsed } = computeDamage(
      { atk: 100, hp: 500, chakra: 100, chakraMax: 100 },
      { multiplier: 2, chakraCost: 40 },
      NEVER
    );
    expect(jutsuUsed).toBe(true);
    expect(chakraUsed).toBe(40);
    expect(damage).toBe(180); // variance minimale : floor(100 * 2 * 0.9)
  });

  it("retombe sur l'attaque simple sans chakra", () => {
    const { damage, chakraUsed, jutsuUsed } = computeDamage(
      { atk: 100, hp: 500, chakra: 10, chakraMax: 100 },
      { multiplier: 2, chakraCost: 40 },
      NEVER
    );
    expect(jutsuUsed).toBe(false);
    expect(chakraUsed).toBe(0);
    expect(damage).toBe(90);
  });

  it("régénère le chakra avec le temps (5 % du max par minute)", () => {
    expect(computeChakraRegen(200, 60_000)).toBe(10);
    expect(computeChakraRegen(100, -5_000)).toBe(0);
  });
});

describe("gains hors-ligne", () => {
  it("plafonne l'accumulation à 8 heures", () => {
    const s = { ...createDefaultState(0), lastSeenAt: 0 };
    const rates = baseIdleRates(s);
    const gains = computeIdleGains(s, rates, 100 * 3_600_000);
    expect(gains.creditedMs).toBe(8 * 3_600_000);
    expect(gains.exp).toBe(Math.floor(rates.expPerHour * 8));
  });

  it("ne crédite rien pour un temps négatif ou nul", () => {
    const s = { ...createDefaultState(0), lastSeenAt: 10_000 };
    const gains = computeIdleGains(s, { expPerHour: 600, ryoPerHour: 400 }, 5_000);
    expect(gains.exp).toBe(0);
    expect(gains.ryo).toBe(0);
  });
});

describe("migration des sauvegardes", () => {
  it("retourne l'état par défaut sur une entrée invalide", () => {
    const s = migrateState("n'importe quoi", 1000);
    expect(s.level).toBe(1);
    expect(s.lastSeenAt).toBe(1000);
  });

  it("convertit `stones` (v1) en `fragments` (v2)", () => {
    const s = migrateState({ version: 1, stones: 42, level: 3, ryo: 100 }, 2000);
    expect(s.version).toBeGreaterThanOrEqual(2);
    expect(s.fragments).toBe(42);
    expect(s.level).toBe(3);
  });

  it("purge les ninjas d'équipe non possédés", () => {
    const s = migrateState({ version: 2, ninjas: ["kaen"], team: ["kaen", "raiden"] }, 3000);
    expect(s.team).toEqual(["kaen"]);
  });
});
