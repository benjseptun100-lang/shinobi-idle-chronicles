/**
 * Shinobi - Idle Chronicles :: événement hebdomadaire mondial.
 *
 * Module pur : un événement en rotation chaque semaine (seed = semaine ISO,
 * même mécanisme que la quête de guilde) qui applique des bonus globaux :
 * exp, ryō, fragments (missions et gains hors-ligne) et taux de SSR des
 * invocations. Aucun état persisté : tout se dérive de la semaine courante.
 */

import { weekKeyOf } from "./guild-quest.ts";

export interface EventBonuses {
  /** Bonus d'expérience en pourcentage (idle, missions, quêtes non concernées). */
  expPct?: number;
  /** Bonus de ryō en pourcentage (idle et missions). */
  ryoPct?: number;
  /** Bonus de fragments en pourcentage (missions). */
  fragmentsPct?: number;
  /** Bonus de taux de SSR en points de pourcentage (invocations). */
  ssrPct?: number;
}

export interface WorldEvent {
  id: string;
  name: string;
  icon: string;
  description: string;
  bonuses: EventBonuses;
}

export const EVENT_POOL: WorldEvent[] = [
  {
    id: "evt-brasier",
    icon: "🌋",
    name: "Semaine du Brasier",
    description: "+20 % d'expérience et +25 % de fragments cette semaine.",
    bonuses: { expPct: 20, fragmentsPct: 25 },
  },
  {
    id: "evt-fortune",
    icon: "💰",
    name: "Semaine de la Fortune",
    description: "+30 % de ryō (hors-ligne et missions) et +1 % de taux de SSR.",
    bonuses: { ryoPct: 30, ssrPct: 1 },
  },
  {
    id: "evt-tempete",
    icon: "⚡",
    name: "Semaine des Tempêtes",
    description: "+25 % d'expérience et +15 % de ryō cette semaine.",
    bonuses: { expPct: 25, ryoPct: 15 },
  },
  {
    id: "evt-festival",
    icon: "🎌",
    name: "Festival du Village",
    description: "+50 % de fragments et +2 % de taux de SSR sur toutes les invocations.",
    bonuses: { fragmentsPct: 50, ssrPct: 2 },
  },
];

/** Événement de la semaine courante, en rotation déterministe. */
export function eventFor(now = Date.now()): WorldEvent {
  const m = /(\d+)-W(\d+)/.exec(weekKeyOf(now));
  const seed = m ? Number(m[1]) * 100 + Number(m[2]) : 0;
  return EVENT_POOL[Math.abs(seed) % EVENT_POOL.length];
}

/** Multiplicateur d'expérience de l'événement (1 si aucun bonus). */
export function eventExpMultiplier(event: WorldEvent | null): number {
  return 1 + (event?.bonuses.expPct ?? 0) / 100;
}

/** Multiplicateur de ryō de l'événement. */
export function eventRyoMultiplier(event: WorldEvent | null): number {
  return 1 + (event?.bonuses.ryoPct ?? 0) / 100;
}

/** Multiplicateur de fragments de l'événement. */
export function eventFragmentsMultiplier(event: WorldEvent | null): number {
  return 1 + (event?.bonuses.fragmentsPct ?? 0) / 100;
}

/** Bonus de taux de SSR de l'événement, en fraction (ex. 0.02 pour +2 %). */
export function eventSsrBonus(event: WorldEvent | null): number {
  return (event?.bonuses.ssrPct ?? 0) / 100;
}

/** Instant de fin de la semaine ISO courante (lundi suivant, 00:00 locale). */
export function eventEndsAt(now = Date.now()): number {
  const d = new Date(now);
  const dayNum = (d.getDay() + 6) % 7; // lundi = 0
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + (7 - dayNum), 0, 0, 0);
  return end.getTime();
}

/** Millisecondes restantes avant la fin de l'événement courant. */
export function msUntilEventEnd(now = Date.now()): number {
  return Math.max(0, eventEndsAt(now) - now);
}
