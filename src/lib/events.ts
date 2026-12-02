/**
 * Shinobi - Idle Chronicles :: événement hebdomadaire mondial.
 *
 * Module pur : un événement en rotation chaque semaine (seed = semaine ISO,
 * même mécanisme que la quête de guilde) qui applique des bonus globaux :
 * exp, ryō, fragments (missions et gains hors-ligne) et taux de SSR des
 * invocations. Chaque événement propose en outre un objectif hebdomadaire
 * (victoires de missions depuis le début de la semaine, snapshot) dont la
 * récompense se réclame une fois par semaine.
 */

import { weekKeyOf } from "./guild-quest.ts";
import { RANKS } from "./rpg.ts";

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

export interface EventObjective {
  /** Victoires de missions requises pendant la semaine de l'événement. */
  amount: number;
  /** Récompense réclamable une fois par semaine. */
  rewards: { exp: number; ryo: number; fragments: number };
}

export interface WorldEvent {
  id: string;
  name: string;
  icon: string;
  description: string;
  /** Couleur d'accent de l'événement (hexadécimal RVB). */
  color: string;
  bonuses: EventBonuses;
  /** Objectif de la semaine de l'événement. */
  objective: EventObjective;
}

export const EVENT_POOL: WorldEvent[] = [
  {
    id: "evt-brasier",
    icon: "🌋",
    color: "#f97316",
    name: "Semaine du Brasier",
    description: "+20 % d'expérience et +25 % de fragments cette semaine.",
    bonuses: { expPct: 20, fragmentsPct: 25 },
    objective: { amount: 10, rewards: { exp: 800, ryo: 800, fragments: 30 } },
  },
  {
    id: "evt-fortune",
    icon: "💰",
    color: "#facc15",
    name: "Semaine de la Fortune",
    description: "+30 % de ryō (hors-ligne et missions) et +1 % de taux de SSR.",
    bonuses: { ryoPct: 30, ssrPct: 1 },
    objective: { amount: 8, rewards: { exp: 600, ryo: 1_200, fragments: 20 } },
  },
  {
    id: "evt-tempete",
    icon: "⚡",
    color: "#38bdf8",
    name: "Semaine des Tempêtes",
    description: "+25 % d'expérience et +15 % de ryō cette semaine.",
    bonuses: { expPct: 25, ryoPct: 15 },
    objective: { amount: 12, rewards: { exp: 1_000, ryo: 700, fragments: 40 } },
  },
  {
    id: "evt-festival",
    icon: "🎌",
    color: "#f472b6",
    name: "Festival du Village",
    description: "+50 % de fragments et +2 % de taux de SSR sur toutes les invocations.",
    bonuses: { fragmentsPct: 50, ssrPct: 2 },
    objective: { amount: 6, rewards: { exp: 500, ryo: 500, fragments: 60 } },
  },
  {
    id: "evt-givre",
    icon: "❄️",
    color: "#7dd3fc",
    name: "Semaine du Givre",
    description: "+15 % d'expérience, +15 % de ryō et +15 % de fragments : l'équilibre glacial.",
    bonuses: { expPct: 15, ryoPct: 15, fragmentsPct: 15 },
    objective: { amount: 9, rewards: { exp: 750, ryo: 750, fragments: 35 } },
  },
  {
    id: "evt-aube",
    icon: "🌅",
    color: "#fbbf24",
    name: "Semaine de l'Aube",
    description: "+35 % d'expérience sur les gains hors-ligne et les missions.",
    bonuses: { expPct: 35 },
    objective: { amount: 10, rewards: { exp: 900, ryo: 400, fragments: 25 } },
  },
  {
    id: "evt-ombre",
    icon: "🌙",
    color: "#a78bfa",
    name: "Semaine de l'Ombre",
    description: "+40 % de fragments sur toutes les missions.",
    bonuses: { fragmentsPct: 40 },
    objective: { amount: 7, rewards: { exp: 550, ryo: 550, fragments: 45 } },
  },
  {
    id: "evt-dragon",
    icon: "🐉",
    color: "#f87171",
    name: "Semaine du Dragon",
    description: "+10 % d'expérience, +10 % de ryō, +10 % de fragments et +1 % de taux de SSR.",
    bonuses: { expPct: 10, ryoPct: 10, fragmentsPct: 10, ssrPct: 1 },
    objective: { amount: 14, rewards: { exp: 1_500, ryo: 1_500, fragments: 80 } },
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

// ---------------------------------------------------------------------------
// Convergence du Dernier Jour : événement spécial de fin de mois
// ---------------------------------------------------------------------------

/** Nombre de derniers jours du mois couverts par l'événement spécial. */
export const SPECIAL_EVENT_LAST_DAYS = 3;

/**
 * Événement spécial de fin de mois : bonus amplifiés appliqués par-dessus
 * l'événement hebdomadaire pendant les trois derniers jours de chaque mois.
 */
export const FIN_DE_MOIS_EVENT: Pick<
  WorldEvent,
  "id" | "icon" | "name" | "description" | "color" | "bonuses"
> = {
  id: "evt-convergence",
  icon: "🌑",
  color: "#c084fc",
  name: "Convergence du Dernier Jour",
  description:
    "Les trois derniers jours du mois : +30 % d'expérience, de ryō et de fragments, +2 % de taux de SSR.",
  bonuses: { expPct: 30, ryoPct: 30, fragmentsPct: 30, ssrPct: 2 },
};

/** Instant de fin du mois courant (1er du mois suivant, 00:00 locale). */
export function monthEndsAt(now = Date.now()): number {
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth() + 1, 1, 0, 0, 0).getTime();
}

/** L'événement spécial de fin de mois est-il actif ? */
export function specialEventActive(now = Date.now()): boolean {
  return monthEndsAt(now) - now <= SPECIAL_EVENT_LAST_DAYS * 86_400_000;
}

/**
 * Événement réellement actif : l'événement hebdomadaire, amplifié par la
 * Convergence du Dernier Jour en fin de mois. L'identifiant et l'objectif
 * hebdomadaire de l'événement sont préservés : la réclamation reste possible.
 */
export function activeEventFor(now = Date.now()): WorldEvent {
  const weekly = eventFor(now);
  if (!specialEventActive(now)) return weekly;
  const b = weekly.bonuses;
  const f = FIN_DE_MOIS_EVENT.bonuses;
  return {
    ...weekly,
    icon: FIN_DE_MOIS_EVENT.icon,
    color: FIN_DE_MOIS_EVENT.color,
    name: `${weekly.name} · ${FIN_DE_MOIS_EVENT.name}`,
    description: `${weekly.description} ${FIN_DE_MOIS_EVENT.description}`,
    bonuses: {
      expPct: (b.expPct ?? 0) + (f.expPct ?? 0),
      ryoPct: (b.ryoPct ?? 0) + (f.ryoPct ?? 0),
      fragmentsPct: (b.fragmentsPct ?? 0) + (f.fragmentsPct ?? 0),
      ssrPct: (b.ssrPct ?? 0) + (f.ssrPct ?? 0),
    },
  };
}

/**
 * Millisecondes avant l'ouverture de la fenêtre de Convergence du Dernier
 * Jour, ou null si la fenêtre est déjà ouverte. Sert à l'annonce en amont.
 */
export function msUntilSpecialEventStart(now = Date.now()): number | null {
  if (specialEventActive(now)) return null;
  const start = monthEndsAt(now) - SPECIAL_EVENT_LAST_DAYS * 86_400_000;
  return Math.max(0, start - now);
}

/** Millisecondes restantes avant la fin de l'événement réellement actif. */
export function msUntilActiveEventEnd(now = Date.now()): number {
  if (specialEventActive(now)) return Math.max(0, monthEndsAt(now) - now);
  return msUntilEventEnd(now);
}

// ---------------------------------------------------------------------------
// Calendrier lunaire : fenêtres d'événements à venir
// ---------------------------------------------------------------------------

/** Fenêtre calendaire d'un événement hebdomadaire (semaine ISO). */
export interface EventWindow {
  event: WorldEvent;
  start: number;
  end: number;
}

/**
 * Fenêtres des semaines ISO à venir, en commençant par la semaine courante.
 * Chaque fenêtre couvre du lundi 00:00 au lundi suivant 00:00 (heure locale).
 */
export function upcomingEventWindows(now = Date.now(), count = 4): EventWindow[] {
  const windows: EventWindow[] = [];
  const currentEnd = eventEndsAt(now);
  for (let i = 0; i < count; i++) {
    const end = currentEnd + i * 7 * 86_400_000;
    const start = end - 7 * 86_400_000;
    windows.push({ event: eventFor(start + 86_400_000), start, end });
  }
  return windows;
}

/** Fenêtre de Convergence du Dernier Jour (trois derniers jours d'un mois). */
export interface ConvergenceWindow {
  start: number;
  end: number;
}

/**
 * Fenêtres de Convergence à venir, y compris celle en cours si elle est
 * active. La première correspond à la fin du mois courant.
 */
export function upcomingConvergenceWindows(now = Date.now(), count = 2): ConvergenceWindow[] {
  const windows: ConvergenceWindow[] = [];
  const d = new Date(now);
  for (let m = 0; windows.length < count && m < count + 2; m++) {
    const end = new Date(d.getFullYear(), d.getMonth() + 1 + m, 1, 0, 0, 0).getTime();
    const start = end - SPECIAL_EVENT_LAST_DAYS * 86_400_000;
    if (end > now) windows.push({ start, end });
  }
  return windows;
}

// ---------------------------------------------------------------------------
// Objectif hebdomadaire de l'événement
// ---------------------------------------------------------------------------

export interface EventQuestState {
  /** Clé de semaine ISO « AAAA-Www » de l'objectif courant. */
  weekKey: string;
  /** Compteur de victoires au début de la semaine (snapshot). */
  baseVictories: number;
  /** Récompense de la semaine déjà réclamée. */
  claimed: boolean;
}

export function createEventQuestState(now = Date.now()): EventQuestState {
  return { weekKey: weekKeyOf(now), baseVictories: 0, claimed: false };
}

/** Bascule de semaine : nouveau snapshot du compteur de victoires. */
export function rollEventQuest(
  state: EventQuestState,
  victories: number,
  now = Date.now()
): EventQuestState {
  const key = weekKeyOf(now);
  if (state.weekKey === key) return state;
  return { weekKey: key, baseVictories: victories, claimed: false };
}

/** Victoires remportées depuis le début de la semaine de l'événement. */
export function eventQuestProgress(
  event: WorldEvent,
  state: EventQuestState,
  victories: number
): number {
  return Math.max(0, Math.min(event.objective.amount, victories - state.baseVictories));
}

/** Réclame la récompense de l'objectif. Pur : lève une erreur sinon. */
export function claimEventQuest(
  event: WorldEvent,
  state: EventQuestState,
  victories: number,
  now = Date.now()
): EventQuestState {
  if (state.weekKey !== weekKeyOf(now)) throw new Error("Objectif de la semaine à replanifier.");
  if (event.id !== eventFor(now).id) throw new Error("Événement hors rotation de la semaine.");
  if (state.claimed) throw new Error("Récompense déjà réclamée cette semaine.");
  if (eventQuestProgress(event, state, victories) < event.objective.amount) {
    throw new Error("Objectif de l'événement incomplet.");
  }
  return { ...state, claimed: true };
}

/** Normalise un état d'objectif lu d'une sauvegarde (formats anciens). */
export function normalizeEventQuest(raw: unknown, now = Date.now()): EventQuestState {
  const r = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const int = (v: unknown): number =>
    typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
  return {
    weekKey: typeof r.weekKey === "string" ? r.weekKey : weekKeyOf(now),
    baseVictories: int(r.baseVictories),
    claimed: r.claimed === true,
  };
}

// ---------------------------------------------------------------------------
// Récompenses d'objectif évolutives selon le rang du joueur
// ---------------------------------------------------------------------------

/** Palier de bonus de récompense par rang atteint, en pourcentage. */
export const EVENT_REWARD_RANK_STEP_PCT = 15;

/** Index du rang courant du joueur dans RANKS (0 = Aspirant). */
function rankIndexForLevel(level: number): number {
  let index = 0;
  for (let i = 0; i < RANKS.length; i++) {
    if (level >= RANKS[i].minLevel) index = i;
  }
  return index;
}

/** Bonus de récompense d'objectif selon le rang, en pourcentage (Kage : +75 %). */
export function eventRewardBonusPct(level: number): number {
  return EVENT_REWARD_RANK_STEP_PCT * rankIndexForLevel(level);
}

/** Récompense d'objectif ajustée au rang du joueur (arithmétique entière). */
export function eventObjectiveRewards(
  objective: EventObjective,
  level: number
): { exp: number; ryo: number; fragments: number } {
  const pct = eventRewardBonusPct(level);
  const scale = (n: number) => Math.round((n * (100 + pct)) / 100);
  return {
    exp: scale(objective.rewards.exp),
    ryo: scale(objective.rewards.ryo),
    fragments: scale(objective.rewards.fragments),
  };
}

// ---------------------------------------------------------------------------
// Statistiques d'événements (écran dédié de l'onglet Événements)
// ---------------------------------------------------------------------------

/** Statistiques d'événements dérivées de l'historique persistant. */
export interface EventStats {
  /** Objectifs réclamés au total, tous événements confondus. */
  totalClaims: number;
  /** Événement le plus réclamé (null si aucun objectif réclamé). */
  bestEventId: string | null;
  /** Objectifs réclamés pour le meilleur événement. */
  bestEventClaims: number;
  /** Série chronologique des N dernières semaines ISO (la dernière est la semaine courante). */
  weekly: { week: string; claims: number }[];
  /** Semaines écoulées depuis la première réclamation (0 si aucune). */
  weeksActive: number;
  /** Taux de participation : semaines avec réclamation sur semaines actives. */
  participationPct: number;
}

/**
 * Statistiques d'événements : total, meilleur événement, série hebdomadaire
 * des objectifs réclamés et taux de participation depuis la première
 * réclamation. Pur et testable.
 */
export function eventStats(
  eventHistory: Record<string, number>,
  claimsByWeek: Record<string, number>,
  now = Date.now(),
  weeks = 8
): EventStats {
  let totalClaims = 0;
  for (const v of Object.values(eventHistory)) {
    totalClaims += Math.max(0, Math.floor(v));
  }
  // Meilleur événement : parcours du bassin pour un résultat déterministe.
  let bestEventId: string | null = null;
  let bestEventClaims = 0;
  for (const e of EVENT_POOL) {
    const claims = Math.max(0, Math.floor(eventHistory[e.id] ?? 0));
    if (claims > bestEventClaims) {
      bestEventId = e.id;
      bestEventClaims = claims;
    }
  }
  // Série des N dernières semaines ISO (7 jours de moins par cran arrière).
  const weekly: { week: string; claims: number }[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const week = weekKeyOf(now - i * 7 * 86_400_000);
    weekly.push({ week, claims: Math.max(0, Math.floor(claimsByWeek[week] ?? 0)) });
  }
  // Semaines actives : de la plus ancienne réclamation à la semaine courante.
  let weeksActive = 0;
  const earliest = weekly.find((w) => w.claims > 0);
  if (earliest) {
    weeksActive = weekly.filter((w) => w.week >= earliest.week).length;
  }
  const weeksWithClaim = weekly.filter((w) => w.claims > 0).length;
  const participationPct = weeksActive > 0 ? Math.floor((weeksWithClaim / weeksActive) * 100) : 0;
  return { totalClaims, bestEventId, bestEventClaims, weekly, weeksActive, participationPct };
}
