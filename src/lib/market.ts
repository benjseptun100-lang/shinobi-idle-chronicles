/**
 * Shinobi - Idle Chronicles :: Marché / Échoppe.
 *
 * Achat et vente d'armes et d'artefacts. Logique pure, testable :
 * le prix d'achat vient du catalogue `EQUIPMENT`, la vente restitue
 * une fraction du prix. Le Miroir des Anciens n'est pas vendu :
 * il s'obtient uniquement via le coffre VIP.
 */

import { addFragments, addRyo, type PlayerState } from "./game.ts";
import { EQUIPMENT, MAX_ITEM_LEVEL, type Equipment, type Equipped } from "./rpg.ts";

/** La vente restitue 50 % du prix d'achat. */
export const SELL_RATE = 0.5;

export interface OwnedEquipment {
  owned: string[];
  equipped: Equipped;
  /** Niveau d'amélioration (0..MAX_ITEM_LEVEL) par article possédé. */
  levels: Record<string, number>;
}

/** Coût d'amélioration d'un article : croissant avec le niveau et la rareté. */
export function enhanceCost(level: number, rarity: Equipment["rarity"]): number {
  const base = 250 * (level + 1);
  return base * (rarity === "epique" ? 3 : rarity === "rare" ? 2 : 1);
}

export interface EnhanceResult {
  player: PlayerState;
  equipment: OwnedEquipment;
}

/**
 * Améliore un article possédé : consomme des ryō et monte le niveau
 * (jusqu'à `MAX_ITEM_LEVEL`, +10 % de bonus par niveau dans `computeStats`).
 */
export function enhanceItem(
  player: PlayerState,
  equipment: OwnedEquipment,
  itemId: string
): EnhanceResult {
  const item = findItem(itemId);
  if (!equipment.owned.includes(itemId)) {
    throw new Error("Article non possédé.");
  }
  const level = Math.max(0, Math.min(MAX_ITEM_LEVEL, equipment.levels[itemId] ?? 0));
  if (level >= MAX_ITEM_LEVEL) {
    throw new Error("Niveau d'amélioration maximum atteint.");
  }
  const cost = enhanceCost(level, item.rarity);
  if (player.ryo < cost) {
    throw new Error(`Ryō insuffisants : ${cost} requis.`);
  }
  return {
    player: addRyo(player, -cost),
    equipment: {
      ...equipment,
      levels: { ...equipment.levels, [itemId]: level + 1 },
    },
  };
}

export function sellPrice(item: Equipment): number {
  return Math.floor(item.price * SELL_RATE);
}

/** Stock de l'échoppe : tout le catalogue sauf les articles VIP (prix nul). */
export function shopStock(): Equipment[] {
  return EQUIPMENT.filter((e) => e.price > 0);
}

export function findItem(id: string): Equipment {
  const item = EQUIPMENT.find((e) => e.id === id);
  if (!item) throw new Error(`Article inconnu : ${id}`);
  return item;
}

// ---------------------------------------------------------------------------
// Achat
// ---------------------------------------------------------------------------

export interface BuyResult {
  player: PlayerState;
  equipment: OwnedEquipment;
}

/** Achète un article : vérifie le prix, la possession et les fonds. */
export function buyItem(
  player: PlayerState,
  equipment: OwnedEquipment,
  itemId: string
): BuyResult {
  const item = findItem(itemId);
  if (equipment.owned.includes(itemId)) {
    throw new Error("Article déjà possédé.");
  }
  if (item.price <= 0) {
    throw new Error("Cet article ne s'achète pas : il s'obtient via le coffre VIP.");
  }
  if (player.ryo < item.price) {
    throw new Error("Ryō insuffisants.");
  }
  const nextEquip: OwnedEquipment = {
    owned: [...equipment.owned, itemId],
    equipped: equipment.equipped,
    levels: { ...equipment.levels, [itemId]: 0 },
  };
  // Équipe automatiquement si l'emplacement est vide.
  if (nextEquip.equipped[item.slot] === null) {
    nextEquip.equipped = { ...nextEquip.equipped, [item.slot]: itemId };
  }
  return { player: addRyo(player, -item.price), equipment: nextEquip };
}

// ---------------------------------------------------------------------------
// Équipement et vente
// ---------------------------------------------------------------------------

/** Équipe un article possédé sur son emplacement (arme ou artefact). */
export function equipItem(
  equipment: OwnedEquipment,
  itemId: string
): OwnedEquipment {
  const item = findItem(itemId);
  if (!equipment.owned.includes(itemId)) {
    throw new Error("Article non possédé.");
  }
  return {
    owned: equipment.owned,
    equipped: { ...equipment.equipped, [item.slot]: itemId },
    levels: equipment.levels,
  };
}

/** Retire l'article équipé sur un emplacement. */
export function unequipSlot(
  equipment: OwnedEquipment,
  slot: Equipment["slot"]
): OwnedEquipment {
  return {
    owned: equipment.owned,
    equipped: { ...equipment.equipped, [slot]: null },
    levels: equipment.levels,
  };
}

export interface SellResult {
  player: PlayerState;
  equipment: OwnedEquipment;
  /** Ryô obtenus par la vente. */
  gained: number;
}

/**
 * Vend un article possédé : interdit s'il est équipé (déséquipez-le d'abord).
 * Les bonus de statistiques sont recalculés par `computeStats`.
 */
export function sellItem(
  player: PlayerState,
  equipment: OwnedEquipment,
  itemId: string
): SellResult {
  const item = findItem(itemId);
  if (!equipment.owned.includes(itemId)) {
    throw new Error("Article non possédé.");
  }
  const equippedSlots = Object.values(equipment.equipped);
  if (equippedSlots.includes(itemId)) {
    throw new Error("Déséquipez l'article avant de le vendre.");
  }
  const gained = sellPrice(item);
  const levels = { ...equipment.levels };
  delete levels[itemId];
  return {
    player: addRyo(player, gained),
    equipment: {
      owned: equipment.owned.filter((id) => id !== itemId),
      equipped: equipment.equipped,
      levels,
    },
    gained,
  };
}

/** Fragments de base obtenus en démantelant un article, selon sa rareté. */
export const DISMANTLE_FRAGMENTS: Record<Equipment["rarity"], number> = {
  commun: 5,
  rare: 15,
  epique: 40,
};

/** Fragments obtenus en démantelant : base de rareté + 2 par niveau d'amélioration. */
export function dismantleFragments(item: Equipment, level = 0): number {
  return DISMANTLE_FRAGMENTS[item.rarity] + Math.max(0, level) * 2;
}

export interface DismantleResult {
  player: PlayerState;
  equipment: OwnedEquipment;
  /** Fragments d'invocation obtenus. */
  gained: number;
}

/**
 * Démantèle un article possédé en fragments d'invocation (source alternative
 * pour l'évolution/éveil et les talents) : interdit s'il est équipé.
 */
export function dismantleItem(
  player: PlayerState,
  equipment: OwnedEquipment,
  itemId: string
): DismantleResult {
  const item = findItem(itemId);
  if (!equipment.owned.includes(itemId)) {
    throw new Error("Article non possédé.");
  }
  if (Object.values(equipment.equipped).includes(itemId)) {
    throw new Error("Déséquipez l'article avant de le démanteler.");
  }
  const level = equipment.levels[itemId] ?? 0;
  const gained = dismantleFragments(item, level);
  const levels = { ...equipment.levels };
  delete levels[itemId];
  return {
    player: addFragments(player, gained),
    equipment: {
      owned: equipment.owned.filter((id) => id !== itemId),
      equipped: equipment.equipped,
      levels,
    },
    gained,
  };
}
