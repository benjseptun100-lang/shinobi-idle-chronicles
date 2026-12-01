import { describe, expect, it } from "vitest";
import { createDefaultState } from "../lib/game.ts";
import { EQUIPMENT, MAX_ITEM_LEVEL, computeStats, setProgress } from "../lib/rpg.ts";
import {
  buyItem,
  enhanceCost,
  enhanceItem,
  equipItem,
  sellItem,
  sellPrice,
  shopStock,
  unequipSlot,
  type OwnedEquipment,
} from "../lib/market.ts";
import {
  openVipChest,
  vipChestAvailable,
  vipChestContents,
  activateVip,
} from "../lib/payments.ts";

const EMPTY: OwnedEquipment = {
  owned: [],
  equipped: { arme: null, artefact: null, tenue: null, talisman: null },
  levels: {},
};

describe("échoppe", () => {
  it("exclut les articles VIP du stock (prix nul)", () => {
    const stock = shopStock();
    expect(stock.length).toBe(EQUIPMENT.length - 1);
    expect(stock.some((e) => e.id === "miroir-anciens")).toBe(false);
  });

  it("refuse un achat sans ryō suffisants", () => {
    const poor = { ...createDefaultState(0), ryo: 10 };
    expect(() => buyItem(poor, EMPTY, "kunai")).toThrow();
  });

  it("refuse un double achat", () => {
    const rich = { ...createDefaultState(0), ryo: 10_000 };
    const { equipment } = buyItem(rich, EMPTY, "kunai");
    expect(() => buyItem(rich, equipment, "kunai")).toThrow();
  });

  it("débite le prix et équipe automatiquement si l'emplacement est libre", () => {
    const rich = { ...createDefaultState(0), ryo: 10_000 };
    const { player, equipment } = buyItem(rich, EMPTY, "kunai");
    expect(player.ryo).toBe(10_000 - 120);
    expect(equipment.owned).toContain("kunai");
    expect(equipment.equipped.arme).toBe("kunai");
  });

  it("n'écrase pas un emplacement déjà occupé", () => {
    const rich = { ...createDefaultState(0), ryo: 100_000 };
    const first = buyItem(rich, EMPTY, "kunai").equipment;
    const second = buyItem(rich, first, "katana-brume");
    expect(second.equipment.equipped.arme).toBe("kunai");
  });

  it("vend à 50 % du prix et interdit la vente d'un article équipé", () => {
    const rich = { ...createDefaultState(0), ryo: 10_000 };
    expect(sellPrice(EQUIPMENT[0])).toBe(60);
    const { player, equipment } = buyItem(rich, EMPTY, "kunai");
    expect(() => sellItem(player, equipment, "kunai")).toThrow();
    const unequipped = unequipSlot(equipment, "arme");
    const sale = sellItem(player, unequipped, "kunai");
    expect(sale.gained).toBe(60);
    expect(sale.player.ryo).toBe(player.ryo + 60);
    expect(sale.equipment.owned).not.toContain("kunai");
  });

  it("équipe et déséquipe un article possédé", () => {
    const rich = { ...createDefaultState(0), ryo: 10_000 };
    const { equipment } = buyItem(rich, EMPTY, "kunai");
    const unequipped = unequipSlot(equipment, "arme");
    expect(unequipped.equipped.arme).toBeNull();
    expect(equipItem(unequipped, "kunai").equipped.arme).toBe("kunai");
    expect(() => equipItem(unequipped, "katana-brume")).toThrow();
  });
});

describe("amélioration et ensembles d'équipement", () => {
  it("améliore un article possédé contre des ryō, avec plafond", () => {
    const rich = { ...createDefaultState(0), ryo: 1_000_000 };
    const { player, equipment } = buyItem(rich, EMPTY, "katana-brume");
    expect(equipment.levels["katana-brume"]).toBe(0);
    const cost = enhanceCost(0, "rare");
    const e1 = enhanceItem(player, equipment, "katana-brume");
    expect(e1.equipment.levels["katana-brume"]).toBe(1);
    expect(e1.player.ryo).toBe(player.ryo - cost);
    expect(enhanceCost(1, "rare")).toBeGreaterThan(cost);
    expect(() => enhanceItem(player, EMPTY, "katana-brume")).toThrow();
    const maxed: OwnedEquipment = { ...e1.equipment, levels: { "katana-brume": MAX_ITEM_LEVEL } };
    expect(() => enhanceItem(rich, maxed, "katana-brume")).toThrow();
  });

  it("applique le niveau de l'article et active le bonus de set dans computeStats", () => {
    const state = { ...createDefaultState(0), ninjas: ["kaen"], team: ["kaen"] };
    const one = { arme: "katana-brume" as string | null, artefact: null, tenue: null, talisman: null };
    expect(computeStats(state, one, { "katana-brume": MAX_ITEM_LEVEL }).force).toBeGreaterThan(
      computeStats(state, one, {}).force
    );
    const two = { ...one, artefact: "foulard-givre" as string | null };
    const sp = setProgress(two);
    expect(sp).toHaveLength(1);
    expect(sp[0].setId).toBe("givre");
    expect(sp[0].active).toBe(true);
    expect(setProgress(one)[0].active).toBe(false);
  });
});

describe("coffre VIP", () => {
  it("contient 1 000 pièces de marché", () => {
    expect(vipChestContents().marketCoins).toBe(1000);
  });

  it("n'est disponible qu'une fois par mois calendaire", () => {
    const vip = activateVip({ active: false, since: null, lastChestAt: null });
    expect(vipChestAvailable(vip, new Date("2026-11-05T10:00:00Z"))).toBe(true);
    const opened = openVipChest(vip, new Date("2026-11-05T10:00:00Z"));
    expect(vipChestAvailable(opened, new Date("2026-11-25T10:00:00Z"))).toBe(false);
    expect(vipChestAvailable(opened, new Date("2026-12-01T00:00:00Z"))).toBe(true);
    expect(() => openVipChest(opened, new Date("2026-11-25T10:00:00Z"))).toThrow();
  });

  it("exige un abonnement actif", () => {
    expect(vipChestAvailable({ active: false, since: null, lastChestAt: null })).toBe(false);
  });
});
