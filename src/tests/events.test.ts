import { describe, expect, it } from "vitest";
import {
  activeEventFor,
  EVENT_POOL,
  eventEndsAt,
  FIN_DE_MOIS_EVENT,
  eventExpMultiplier,
  eventFor,
  eventObjectiveRewards,
  eventRyoMultiplier,
  eventSsrBonus,
  msUntilEventEnd,
  msUntilSpecialEventStart,
  specialEventActive,
  upcomingConvergenceWindows,
  upcomingEventWindows,
} from "../lib/events.ts";
import { computeIdleGains, createDefaultState, pullGacha } from "../lib/game.ts";
import { findMission, missionRewards } from "../lib/combat.ts";

describe("événement hebdomadaire", () => {
  const monday = (y: number, m: number, d: number) => new Date(y, m, d, 12, 0, 0).getTime();
  const w0 = monday(2026, 0, 5);

  it("tourne de façon déterministe sur la semaine ISO", () => {
    const ids = new Set<string>();
    for (let i = 0; i < 8; i++) {
      const t = w0 + i * 7 * 86_400_000;
      expect(eventFor(t).id).toBe(eventFor(t).id);
      ids.add(eventFor(t).id);
    }
    expect(ids.size).toBe(EVENT_POOL.length);
    expect(EVENT_POOL.length).toBe(8);
  });

  it("se termine lundi prochain à 00:00", () => {
    const end = new Date(eventEndsAt(w0 + 86_400_000));
    expect(end.getDay()).toBe(1);
    expect(end.getHours()).toBe(0);
    expect(msUntilEventEnd(w0)).toBeGreaterThan(0);
    expect(msUntilEventEnd(w0)).toBeLessThanOrEqual(7 * 86_400_000);
  });

  it("applique les bonus aux gains hors-ligne et aux missions", () => {
    const ev = eventFor(w0);
    expect(eventExpMultiplier(ev)).toBe(1 + (ev.bonuses.expPct ?? 0) / 100);
    expect(eventRyoMultiplier(null)).toBe(1);
    expect(eventSsrBonus(null)).toBe(0);

    const st = { ...createDefaultState(0), lastSeenAt: 0 };
    const rates = { expPerHour: 100, ryoPerHour: 50 };
    expect(computeIdleGains(st, rates, 3_600_000, { expPct: 20, ryoPct: 30 })).toMatchObject({
      exp: 120,
      ryo: 65,
    });

    const m = findMission("m1-patrouille");
    const r = missionRewards(m, [], 1, { expPct: 20, ryoPct: 30, fragmentsPct: 50 });
    expect(r.exp).toBe(Math.floor(m.rewards.exp * 2 * 1.2));
    expect(r.ryo).toBe(Math.floor(m.rewards.ryo * 2 * 1.3));
    expect(r.fragments).toBe(Math.floor(m.rewards.fragments * 2 * 1.5));
  });

  it("booste le taux de SSR des invocations", () => {
    const rich = { ...createDefaultState(0), ryo: 10_000 };
    const roll035 = () => 0.035;
    const base = pullGacha(rich, roll035);
    expect(base.outcome.kind === "ninja" && base.outcome.ninja.rarity).toBe("SR");
    const boosted = pullGacha(rich, roll035, false, 0.02);
    expect(boosted.outcome.kind === "ninja" && boosted.outcome.ninja.rarity).toBe("SSR");
  });
});

describe("récompenses d'objectif évolutives et convergence de fin de mois", () => {
  it("indexe la récompense d'objectif sur le rang du joueur", () => {
    const obj = { amount: 10, rewards: { exp: 800, ryo: 800, fragments: 30 } };
    expect(eventObjectiveRewards(obj, 1)).toEqual(obj.rewards);
    expect(eventObjectiveRewards(obj, 20)).toEqual({ exp: 1160, ryo: 1160, fragments: 44 });
    expect(eventObjectiveRewards(obj, 40)).toEqual({ exp: 1400, ryo: 1400, fragments: 53 });
  });

  it("amplifie l'événement hebdomadaire les trois derniers jours du mois", () => {
    const jan28 = new Date(2026, 0, 28, 12, 0, 0).getTime();
    const jan29 = new Date(2026, 0, 29, 12, 0, 0).getTime();
    expect(specialEventActive(jan28)).toBe(false);
    expect(specialEventActive(jan29)).toBe(true);
    expect(activeEventFor(jan28)).toBe(eventFor(jan28));
    const merged = activeEventFor(jan29);
    const weekly = eventFor(jan29);
    expect(merged.id).toBe(weekly.id);
    expect(merged.bonuses.expPct).toBe((weekly.bonuses.expPct ?? 0) + 30);
    expect(merged.bonuses.ssrPct).toBe((weekly.bonuses.ssrPct ?? 0) + 2);
  });
});

describe("annonce en amont de la Convergence", () => {
  it("donne le délai d'ouverture, ou null si déjà active", () => {
    const jan29 = new Date(2026, 0, 29, 0, 0, 0).getTime();
    const jan28 = new Date(2026, 0, 28, 12, 0, 0).getTime();
    expect(msUntilSpecialEventStart(jan29)).toBeNull();
    expect(msUntilSpecialEventStart(jan28)).toBe(43_200_000);
  });
});

describe("couleurs d'accent", () => {
  it("donne une couleur hexadécimale valide à chaque événement", () => {
    const HEX = /^#[0-9a-f]{6}$/i;
    for (const e2 of EVENT_POOL) {
      expect(HEX.test(e2.color)).toBe(true);
    }
  });

  it("teinte la fusion de la couleur de la Convergence", () => {
    const jan29 = new Date(2026, 0, 29, 12, 0, 0).getTime();
    expect(activeEventFor(jan29).color).toBe(FIN_DE_MOIS_EVENT.color);
  });
});

describe("calendrier lunaire", () => {
  it("liste les semaines ISO à venir, fenêtre courante comprise", () => {
    const windows = upcomingEventWindows(w0, 4);
    expect(windows).toHaveLength(4);
    expect(new Date(windows[0].start).getDay()).toBe(1);
    expect(windows[0].end - windows[0].start).toBe(7 * 86_400_000);
    expect(new Set(windows.map((w) => w.event.id)).size).toBe(4);
  });

  it("liste les fenêtres de Convergence à venir", () => {
    const jan28 = new Date(2026, 0, 28, 12, 0, 0).getTime();
    const windows = upcomingConvergenceWindows(jan28, 2);
    expect(windows[0].start).toBe(new Date(2026, 0, 29).getTime());
    expect(windows[0].end).toBe(new Date(2026, 1, 1).getTime());
    expect(windows[1].start).toBe(new Date(2026, 1, 26).getTime());
  });
});
