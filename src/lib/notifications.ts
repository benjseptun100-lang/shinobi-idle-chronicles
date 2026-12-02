/**
 * Rappels locaux des événements (Notification API du navigateur) :
 * changement d'événement hebdomadaire, approche à 24 heures et ouverture
 * de la Convergence du Dernier Jour. Préférence opt-in persistée (sic-notif),
 * état déjà constaté persisté (sic-evt-seen). Le calcul des rappels dus est
 * pur et testable sans navigateur.
 */

import {
  eventFor,
  FIN_DE_MOIS_EVENT,
  monthEndsAt,
  msUntilSpecialEventStart,
  SPECIAL_EVENT_LAST_DAYS,
  specialEventActive,
} from "./events.ts";

const NOTIF_KEY = "sic-notif";
const SEEN_KEY = "sic-evt-seen";
const DAY_MS = 86_400_000;
/** Annonce de la Convergence 24 heures avant son ouverture. */
export const CONVERGENCE_APPROACH_MS = 24 * 3_600_000;

export interface ReminderSeen {
  /** Identifiant du dernier événement hebdomadaire constaté. */
  eventId: string | null;
  /** La Convergence a-t-elle déjà été constatée ouverte ? */
  convergenceOpen: boolean;
  /** Clé de la fenêtre de Convergence déjà annoncée (timestamp d'ouverture). */
  convergenceAnnounced: string | null;
}

export interface Reminder {
  title: string;
  body: string;
}

export function notificationsSupported(): boolean {
  return typeof window !== "undefined" && typeof window.Notification === "function";
}

export function notifEnabled(): boolean {
  if (typeof localStorage === "undefined") return false;
  return localStorage.getItem(NOTIF_KEY) === "on";
}

export function setNotifEnabled(on: boolean): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(NOTIF_KEY, on ? "on" : "off");
}

export function notifPermission(): string {
  if (!notificationsSupported()) return "unsupported";
  return window.Notification.permission;
}

export async function requestNotifPermission(): Promise<string> {
  if (!notificationsSupported()) return "unsupported";
  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission;
  }
}

export function sendLocalNotification(title: string, body: string): void {
  if (!notificationsSupported() || !notifEnabled()) return;
  if (window.Notification.permission !== "granted") return;
  try {
    new window.Notification(title, { body });
  } catch {
    // certains navigateurs rejettent la construction : rappel ignoré
  }
}

export function loadReminderSeen(): ReminderSeen {
  if (typeof localStorage === "undefined") {
    return { eventId: null, convergenceOpen: false, convergenceAnnounced: null };
  }
  try {
    const raw = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "null") as Partial<ReminderSeen> | null;
    return {
      eventId: typeof raw?.eventId === "string" ? raw.eventId : null,
      convergenceOpen: raw?.convergenceOpen === true,
      convergenceAnnounced: typeof raw?.convergenceAnnounced === "string" ? raw.convergenceAnnounced : null,
    };
  } catch {
    return { eventId: null, convergenceOpen: false, convergenceAnnounced: null };
  }
}

export function saveReminderSeen(seen: ReminderSeen): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
}

/**
 * Calcule les rappels dus selon l'état déjà constaté (pur et testable) :
 * première exécution silencieuse, changement d'événement hebdomadaire,
 * approche de la Convergence (une fois par fenêtre) et ouverture.
 */
export function computeEventReminders(
  now: number,
  seen: ReminderSeen
): { reminders: Reminder[]; next: ReminderSeen } {
  const reminders: Reminder[] = [];
  const next: ReminderSeen = { ...seen };
  const weekly = eventFor(now);
  if (seen.eventId === null) {
    // première exécution : on enregistre l'événement courant sans notifier
    next.eventId = weekly.id;
  } else if (seen.eventId !== weekly.id) {
    reminders.push({
      title: `${weekly.icon} ${weekly.name}`,
      body: `${weekly.description} L'objectif hebdomadaire est disponible dans l'onglet Événements.`,
    });
    next.eventId = weekly.id;
  }
  const open = specialEventActive(now);
  if (open && !seen.convergenceOpen) {
    reminders.push({
      title: `${FIN_DE_MOIS_EVENT.icon} ${FIN_DE_MOIS_EVENT.name}`,
      body: `${FIN_DE_MOIS_EVENT.description} Réclamez votre objectif pendant la fenêtre pour le succès de Convergence.`,
    });
  }
  next.convergenceOpen = open;
  const ms = msUntilSpecialEventStart(now);
  if (ms !== null && ms <= CONVERGENCE_APPROACH_MS) {
    const key = String(monthEndsAt(now) - SPECIAL_EVENT_LAST_DAYS * DAY_MS);
    if (seen.convergenceAnnounced !== key) {
      reminders.push({
        title: `${FIN_DE_MOIS_EVENT.icon} La ${FIN_DE_MOIS_EVENT.name} approche`,
        body: `La fenêtre s'ouvre dans ${Math.max(1, Math.round(ms / 3_600_000))} heures : ${FIN_DE_MOIS_EVENT.description}`,
      });
      next.convergenceAnnounced = key;
    }
  }
  return { reminders, next };
}

/** Point d'entrée navigateur : vérifie, notifie et persiste l'état constaté. */
export function checkEventReminders(now = Date.now()): Reminder[] {
  const { reminders, next } = computeEventReminders(now, loadReminderSeen());
  saveReminderSeen(next);
  for (const r of reminders) {
    sendLocalNotification(r.title, r.body);
  }
  return reminders;
}
