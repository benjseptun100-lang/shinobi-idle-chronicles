/**
 * Shinobi - Idle Chronicles :: artisanat de sceaux (prestige secondaire).
 *
 * Après un premier Éveil du Kage, l'atelier du village grave des sceaux
 * mineurs permanents contre ryō et fragments d'invocation. Quatre voies
 * (statistiques, expérience, fragments de missions, ryō), jusqu'à dix
 * sceaux chacune, au coût croissant. Module pur et testable.
 */

export type CraftSealId = "vigueur" | "sagacite" | "ferveur" | "fortune";

export interface CraftSeal {
  id: CraftSealId;
  name: string;
  icon: string;
  description: string;
  /** Effet affiché, en pourcentage par sceau gravé. */
  effect: string;
  /** Coût du premier sceau ; le coût croît linéairement avec les gravures. */
  baseCost: { ryo: number; fragments: number };
  /** Nombre maximal de sceaux gravables de ce type. */
  max: number;
  /** Bonus en pourcentage accordé par sceau gravé. */
  bonusPerSeal: number;
}

/** Nombre d'éveils du Kage requis pour ouvrir l'atelier. */
export const CRAFT_UNLOCK_PRESTIGE = 1;

/** Catalogue des sceaux mineurs gravables. */
export const CRAFT_SEALS: CraftSeal[] = [
  {
    id: "vigueur",
    name: "Sceau de Vigueur",
    icon: "⛩",
    description: "Un sceau de pierre gravé à la forge, qui durcit le porteur.",
    effect: "+1 % de statistiques par sceau",
    baseCost: { ryo: 4000, fragments: 15 },
    max: 10,
    bonusPerSeal: 1,
  },
  {
    id: "sagacite",
    name: "Sceau de Sagacité",
    icon: "📜",
    description: "Un parchemin de bibliothèque qui éclaire la progression.",
    effect: "+1 % d'expérience par sceau",
    baseCost: { ryo: 5000, fragments: 20 },
    max: 10,
    bonusPerSeal: 1,
  },
  {
    id: "ferveur",
    name: "Sceau de Ferveur",
    icon: "🔥",
    description: "Une lame de sanctuaire qui aiguise le butin des missions.",
    effect: "+1 % de fragments de missions par sceau",
    baseCost: { ryo: 6000, fragments: 25 },
    max: 10,
    bonusPerSeal: 1,
  },
  {
    id: "fortune",
    name: "Sceau de Fortune",
    icon: "🪙",
    description: "Une pièce d'échoppe trouée qui attire les ryō.",
    effect: "+1 % de ryō (repos et missions) par sceau",
    baseCost: { ryo: 5000, fragments: 20 },
    max: 10,
    bonusPerSeal: 1,
  },
];

export function findCraftSeal(id: string): CraftSeal {
  const seal = CRAFT_SEALS.find((s) => s.id === id);
  if (!seal) throw new Error("Sceau d'artisanat inconnu : " + id);
  return seal;
}

export interface CraftState {
  /** Sceaux gravés par type : identifiant -> nombre. */
  seals: Record<string, number>;
}

export function createCraftState(): CraftState {
  return { seals: {} };
}

/** Sceaux déjà gravés d'un type (0 si absent). */
export function craftedOf(state: CraftState, id: CraftSealId): number {
  const n = state.seals[id];
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Coût du prochain sceau : coût de base multiplié par (déjà gravés + 1). */
export function craftCost(seal: CraftSeal, already: number): { ryo: number; fragments: number } {
  const n = Math.max(0, Math.floor(already));
  return { ryo: seal.baseCost.ryo * (n + 1), fragments: seal.baseCost.fragments * (n + 1) };
}

/** Contexte de gravure : état du joueur nécessaire au calcul. */
export interface CraftContext {
  ryo: number;
  fragments: number;
  /** Éveils du Kage accomplis (l'atelier exige au moins un). */
  prestigeCount: number;
  /** Sceaux de ce type déjà gravés. */
  crafted: number;
}

export type CraftResult =
  | { ok: true; cost: { ryo: number; fragments: number }; total: number }
  | { ok: false; error: string };

/** Applique une gravure : vérifie l'accès, le plafond et les fonds. */
export function craftSeal(id: CraftSealId, ctx: CraftContext): CraftResult {
  const seal = findCraftSeal(id);
  if (ctx.prestigeCount < CRAFT_UNLOCK_PRESTIGE) {
    return { ok: false, error: "L'atelier est scellé : accomplissez un premier Éveil du Kage." };
  }
  if (ctx.crafted >= seal.max) {
    return { ok: false, error: `Voie achevée : ${seal.max} sceaux de ${seal.name} déjà gravés.` };
  }
  const cost = craftCost(seal, ctx.crafted);
  if (ctx.ryo < cost.ryo || ctx.fragments < cost.fragments) {
    return {
      ok: false,
      error: `Fonds insuffisants (${cost.ryo.toLocaleString("fr-FR")} ryō et ${cost.fragments} fragments requis).`,
    };
  }
  return { ok: true, cost, total: ctx.crafted + 1 };
}

/** Bonus total (en pourcentage) d'une voie de sceaux. */
export function craftBonusPct(state: CraftState, id: CraftSealId): number {
  const seal = findCraftSeal(id);
  return Math.min(craftedOf(state, id), seal.max) * seal.bonusPerSeal;
}

/** Bonus de statistiques des Sceaux de Vigueur (pourcentage). */
export function craftStatBonusPct(state: CraftState): number {
  return craftBonusPct(state, "vigueur");
}

/** Bonus d'expérience des Sceaux de Sagacité (pourcentage). */
export function craftExpBonusPct(state: CraftState): number {
  return craftBonusPct(state, "sagacite");
}

/** Multiplicateur de fragments de missions des Sceaux de Ferveur. */
export function craftFragmentsMultiplier(state: CraftState): number {
  return 1 + craftBonusPct(state, "ferveur") / 100;
}

/** Multiplicateur de ryō des Sceaux de Fortune (repos et missions). */
export function craftRyoMultiplier(state: CraftState): number {
  return 1 + craftBonusPct(state, "fortune") / 100;
}

/** Normalise un état d'artisanat lu d'une sauvegarde (formats anciens). */
export function normalizeCraftState(raw: unknown): CraftState {
  const r = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const seals: Record<string, number> = {};
  if (typeof r.seals === "object" && r.seals !== null) {
    for (const seal of CRAFT_SEALS) {
      const v = (r.seals as Record<string, unknown>)[seal.id];
      if (typeof v === "number" && Number.isFinite(v) && v > 0) {
        seals[seal.id] = Math.min(seal.max, Math.floor(v));
      }
    }
  }
  return { seals };
}
