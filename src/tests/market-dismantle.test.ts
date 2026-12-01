import { describe, expect, it } from "vitest";
import {
  DISMANTLE_FRAGMENTS,
  buyItem,
  dismantleFragments,
  dismantleItem,
  enhanceItem,
  equipItem,
  type OwnedEquipment,
} from "../lib/market.ts";
import { createDefaultState } from "../lib/game.ts";

describe("démantèlement d'articles", () => {
  const empty: OwnedEquipment = {
    owned: [],
    equipped: { arme: null, artefact: null, tenue: null, talisman: null },
    levels: {},
  };

  it("fragments selon la rareté, +2 par niveau d'amélioration", () => {
    expect(DISMANTLE_FRAGMENTS).toMatchObject({ commun: 5, rare: 15, epique: 40 });
    expect(dismantleFragments({ id: "a", name: "a", slot: "arme", rarity: "commun", bonuses: {}, price: 10 }, 0)).toBe(5);
    expect(dismantleFragments({ id: "b", name: "b", slot: "arme", rarity: "epique", bonuses: {}, price: 10 }, 5)).toBe(50);
  });

  it("démantèle un article non équipé et retire son niveau", () => {
    const rich = { ...createDefaultState(0), ryo: 100_000 };
    const bought = buyItem(rich, empty, "katana-brume");
    const enhanced = enhanceItem(bought.player, bought.equipment, "katana-brume");
    expect(enhanced.equipment.levels["katana-brume"]).toBe(1);
    const d = dismantleItem(enhanced.player, enhanced.equipment, "katana-brume");
    expect(d.gained).toBe(17); // 15 rare + 2 x niveau 1
    expect(d.player.fragments).toBe(enhanced.player.fragments + 17);
    expect(d.equipment.owned).not.toContain("katana-brume");
    expect(d.equipment.levels["katana-brume"]).toBeUndefined();
    expect(() => dismantleItem(d.player, d.equipment, "katana-brume")).toThrow();
  });

  it("interdit le démantèlement d'un article équipé ou non possédé", () => {
    const rich = { ...createDefaultState(0), ryo: 100_000 };
    const bought = buyItem(rich, empty, "kunai");
    const equipped = equipItem(bought.equipment, "kunai");
    expect(() => dismantleItem(bought.player, equipped, "kunai")).toThrow();
    expect(() => dismantleItem(rich, empty, "kunai")).toThrow();
  });
});
