import { describe, expect, it } from "vitest";
import {
  NINJAS,
  createDefaultState,
  setTeam,
} from "../lib/game.ts";
import {
  AFFINITY_PER_MISSION,
  MAX_GRADE,
  addAffinityPoints,
  affinityRankFor,
  canEvolve,
  effectiveNinja,
  evolutionCost,
  evolveNinja,
  teamSynergy,
} from "../lib/ninja-progression.ts";
import {
  computePowerScore,
  mergeIntoLeaderboard,
  powerTier,
  SAMPLE_LEADERBOARD,
  validateLeaderboardDto,
} from "../lib/leaderboard.ts";
import { EQUIPMENT, SLOTS, TITLES, unlockedTitles } from "../lib/rpg.ts";
import { findMission, resolveTurn } from "../lib/combat.ts";

describe("grades et évolution", () => {
  it("applique +15 % de statistiques par étoile au-delà de la première", () => {
    const kaen = NINJAS.find((n) => n.id === "kaen");
    if (!kaen) throw new Error("ninja de test manquant");
    expect(effectiveNinja(kaen, 2).atk).toBe(Math.floor(kaen.atk * 1.15));
    expect(effectiveNinja(kaen, MAX_GRADE).atk).toBe(Math.floor(kaen.atk * 1.6));
  });

  it("consomme fragments et ryō à chaque évolution", () => {
    let state = {
      ...createDefaultState(0),
      ninjas: ["kaen"],
      team: ["kaen"],
      ryo: 100_000,
      fragments: 10_000,
    };
    state = evolveNinja(state, "kaen");
    const cost = evolutionCost(1);
    expect(state.ninjaGrades["kaen"]).toBe(2);
    expect(state.fragments).toBe(10_000 - cost.fragments);
    expect(state.ryo).toBe(100_000 - cost.ryo);
    expect(() =>
      evolveNinja({ ...state, fragments: 0, ryo: 0, ninjaGrades: { kaen: 4 } }, "kaen")
    ).toThrow();
    expect(canEvolve(MAX_GRADE)).toBe(false);
  });

  it("nourrit l'affinité du meneur à chaque victoire de mission", () => {
    let state = { ...createDefaultState(0), ninjas: ["kaen"], team: ["kaen"] };
    state = addAffinityPoints(state, "kaen", AFFINITY_PER_MISSION * 2);
    expect(affinityRankFor(state.ninjaAffinity["kaen"]).id).toBe("E");
    expect(addAffinityPoints(state, "raiden", 100).ninjaAffinity["raiden"]).toBeUndefined();
  });
});

describe("groupe actif", () => {
  it("filtre doublons, inconnus et dépassements", () => {
    const state = {
      ...createDefaultState(0),
      ninjas: ["kaen", "raiden", "yuki", "mizu"],
    };
    const next = setTeam(state, ["raiden", "raiden", "inexistant", "kaen", "yuki", "mizu"]);
    expect(next.team).toEqual(["raiden", "kaen", "yuki"]);
  });

  it("récompense les groupes aux éléments variés", () => {
    const synergy = teamSynergy(["kaen", "mizu", "iwao"], NINJAS);
    expect(synergy.distinctElements).toBe(3);
    expect(synergy.atkMultiplier).toBe(1.12);
    expect(teamSynergy(["mizu"], NINJAS).atkMultiplier).toBe(1.04);
  });
});

describe("nouvelles options de combat", () => {
  const mission = findMission("m1-patrouille");
  const stats = { force: 20, agilite: 20, chakra: 20, endurance: 20 };

  it("soigne 30 % des PV, deux sutras par combat", () => {
    const combat = createCombat({ mission, playerLevel: 3, stats, lead: null });
    const wounded = {
      ...combat,
      player: { ...combat.player, hp: Math.floor(combat.player.hpMax * 0.2) },
    };
    const healed = resolveTurn(wounded, "soin", () => 0.5);
    expect(healed.state.healUses).toBe(1);
    const second = resolveTurn(healed.state, "soin", () => 0.5);
    expect(second.state.healUses).toBe(0);
    expect(second.state.player.hp).toBeGreaterThan(Math.floor(combat.player.hpMax * 0.4));
  });

  it("refuse le second assaut de groupe", () => {
    const real = createCombat({
      mission,
      playerLevel: 5,
      stats: { force: 30, agilite: 25, chakra: 40, endurance: 28 },
      lead: null,
      teamSize: 2,
    });
    const first = resolveTurn(real, "assaut", () => 0.5);
    expect(first.state.assaultUsed).toBe(true);
    const second = resolveTurn(first.state, "assaut", () => 0.5);
    expect(second.state.log.some((l) => l.includes("déjà utilisé"))).toBe(true);
  });
});

describe("inventaire et personnalisation", () => {
  it("couvre quatre emplacements d'équipement", () => {
    expect(SLOTS).toEqual(["arme", "artefact", "tenue", "talisman"]);
    for (const slot of SLOTS) {
      expect(EQUIPMENT.some((e) => e.slot === slot && e.price > 0)).toBe(true);
    }
  });

  it("déverrouille les titres par niveau", () => {
    expect(unlockedTitles(1).map((t) => t.id)).toEqual(["aspirant"]);
    expect(unlockedTitles(40).length).toBe(TITLES.length);
  });
});

describe("classement global", () => {
  it("croît avec la collection évoluée", () => {
    const fresh = createDefaultState(0);
    const evolved = {
      ...fresh,
      level: 20,
      ninjas: ["kaen", "raiden", "yuki"],
      ninjaGrades: { kaen: 5, raiden: 3, yuki: 1 },
      ninjaAffinity: { kaen: 2500, raiden: 700, yuki: 0 },
    };
    expect(computePowerScore(evolved, 8).total).toBeGreaterThan(
      computePowerScore(fresh, 0).total
    );
  });

  it("positionne le joueur dans le classement des rivaux", () => {
    const view = mergeIntoLeaderboard(SAMPLE_LEADERBOARD, {
      pseudo: "Benji",
      level: 15,
      power: 8_000,
      guildTag: "SKU",
    });
    expect(view.entries.length).toBe(SAMPLE_LEADERBOARD.length + 1);
    expect(view.entries[view.selfRank - 1].isSelf).toBe(true);
    expect(powerTier(25_000).label).toBe("Ligue Légende");
  });

  it("valide les DTO serveur", () => {
    const dto = {
      updatedAt: Date.now(),
      entries: SAMPLE_LEADERBOARD.map((e) => ({
        pseudo: e.pseudo,
        level: e.level,
        power: e.power,
        guildTag: e.guildTag,
      })),
    };
    expect(validateLeaderboardDto(dto).ok).toBe(true);
    expect(validateLeaderboardDto(null).ok).toBe(false);
  });
});
