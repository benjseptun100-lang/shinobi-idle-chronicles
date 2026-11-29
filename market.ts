/**
 * Shinobi - Idle Chronicles :: Marché / Échoppe.
 *
 * Achat et vente d'armes et d'artefacts. Logique pure, testable :
 * le prix d'achat vient du catalogue `EQUIPMENT`, la vente restitue
 * une fraction du prix. Le Miroir des Anciens n'est pas vendu :
 * il s'obtient uniquement via le coffre VIP.
 */

import { addRyo, type PlayerState } from "./game.ts";
import { EQUIPMENT, type Equipment, type Equipped } from "./rpg.ts";

/** La vente restitue 50 % du prix d'achat. */
export const SELL_RATE = 0.5;

export interface OwnedEquipment {
  owned: string[];
  equipped: Equipped;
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
  return { owned: equipment.owned, equipped: { ...equipment.equipped, [item.slot]: itemId } };
}

/** Retire l'article équipé sur un emplacement. */
export function unequipSlot(
  equipment: OwnedEquipment,
  slot: Equipment["slot"]
): OwnedEquipment {
  return { owned: equipment.owned, equipped: { ...equipment.equipped, [slot]: null } };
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
  return {
    player: addRyo(player, gained),
    equipment: { owned: equipment.owned.filter((id) => id !== itemId), equipped: equipment.equipped },
    gained,
  };
}
