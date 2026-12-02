/**
 * Onglet Événements : vue dédiée regroupant l'événement courant (objectif
 * hebdomadaire réclamable), le calendrier lunaire des fenêtres à venir,
 * l'historique des événements et les succès associés.
 */

import { useState } from "react";
import type { UseGameProgress } from "../hooks/use-game-progress.ts";
import {
  activeEventFor,
  eventObjectiveRewards,
  eventQuestProgress,
  eventRewardBonusPct,
  eventStats,
  FIN_DE_MOIS_EVENT,
  msUntilActiveEventEnd,
  rollEventQuest,
  specialEventActive,
  EVENT_POOL,
  upcomingConvergenceWindows,
  upcomingEventWindows,
} from "../lib/events.ts";
import { weekKeyOf } from "../lib/guild-quest.ts";
import { playAchievementSfx, playClaimSfx } from "../lib/sfx.ts";
import { eventBackdropDataUri } from "../assets/event-art.ts";
import { ACHIEVEMENTS } from "../lib/achievements.ts";
import { rankForLevel } from "../lib/rpg.ts";

const EVENT_ACHIEVEMENT_IDS = ["event-first", "event-regular", "convergence", "event-collector"];

function formatNumber(n: number): string {
  return n.toLocaleString("fr-FR");
}

export default function EventsPanel({ game }: { game: UseGameProgress }) {
  const { save, actions } = game;
  const [toast, setToast] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const now = Date.now();
  const event = activeEventFor(now);
  const eventFinDeMois = specialEventActive(now);
  const eventQuest = rollEventQuest(save.eventQuest, save.quests.counters.victoires, now);
  const eventObjDone = eventQuestProgress(event, eventQuest, save.quests.counters.victoires);
  const eventObjClaimable = eventObjDone >= event.objective.amount && !eventQuest.claimed;
  const eventObjRewards = eventObjectiveRewards(event.objective, save.player.level);
  const eventRank = rankForLevel(save.player.level);
  const eventRankPct = eventRewardBonusPct(save.player.level);
  const eventDaysLeft = Math.max(1, Math.ceil(msUntilActiveEventEnd(now) / 86_400_000));
  const calendarWindows = upcomingEventWindows(now, 4);
  const calendarConvergences = upcomingConvergenceWindows(now, 2);
  const fmtDay = (t: number) =>
    new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

  const eventHistory = Object.entries(save.eventHistory)
    .map(([id, count]) => ({ event: EVENT_POOL.find((e) => e.id === id), count }))
    .filter((x) => x.event !== undefined && x.count > 0)
    .sort((a, b) => b.count - a.count);

  const stats = eventStats(save.eventHistory, save.eventClaimsByWeek, now);
  const bestEvent = stats.bestEventId !== null ? EVENT_POOL.find((e) => e.id === stats.bestEventId) ?? null : null;
  const maxWeekly = Math.max(1, ...stats.weekly.map((w) => w.claims));

  const eventAchievements = ACHIEVEMENTS.filter((a) => EVENT_ACHIEVEMENT_IDS.includes(a.id));

  const handleClaimEventQuest = () => {
    const rewards = actions.claimEventQuest();
    if (rewards) {
      playClaimSfx();
      showToast(
        `Objectif « ${event.name} » accompli : +${formatNumber(rewards.exp)} exp, +${formatNumber(rewards.ryo)} ryō, +${formatNumber(rewards.fragments)} fragments !`
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* Événement courant */}
      <section
        className="rounded-2xl border bg-cover bg-center p-4"
        style={{
          borderColor: `${event.color}4d`,
          backgroundImage: `url("${eventBackdropDataUri(event.color, event.icon)}"), linear-gradient(to bottom right, ${event.color}26, rgba(15, 23, 42, 0.6))`,
        }}
      >
        <div className="flex items-baseline justify-between">
          <h3 className="text-base font-semibold text-slate-100">
            {event.icon} {event.name}
          </h3>
          <span className="text-xs" style={{ color: `${event.color}cc` }}>
            {weekKeyOf(now)}
          </span>
        </div>
        <p className="mt-1 text-sm text-slate-400">{event.description}</p>
        <p className="mt-1 text-xs text-slate-500">
          Se termine dans {eventDaysLeft} jour{eventDaysLeft > 1 ? "s" : ""} ({eventFinDeMois ? "fin du mois" : "fin de la semaine ISO"}).
        </p>
        {eventFinDeMois ? (
          <p className="mt-1 text-xs" style={{ color: `${event.color}b3` }}>
            {FIN_DE_MOIS_EVENT.icon} Bonus de la Convergence du Dernier Jour appliqués en plus de l'événement de la semaine.
          </p>
        ) : null}
        <div
          className="mt-3 rounded-xl border bg-slate-900/60 p-3"
          style={{ borderColor: `${event.color}33` }}
        >
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-slate-300">Objectif hebdomadaire</span>
            <span className="text-xs" style={{ color: `${event.color}cc` }}>
              {formatNumber(Math.min(eventObjDone, event.objective.amount))}/{formatNumber(event.objective.amount)} victoires
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.min(100, (eventObjDone / event.objective.amount) * 100)}%`,
                backgroundImage: `linear-gradient(to right, ${event.color}, #ec4899)`,
              }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Récompense de rang {eventRank.name} (+{eventRankPct} %) : +{formatNumber(eventObjRewards.exp)} exp, +{formatNumber(eventObjRewards.ryo)} ryō, +{formatNumber(eventObjRewards.fragments)} fragments.
          </p>
          {eventQuest.claimed ? (
            <p className="mt-2 text-xs font-semibold text-emerald-400">Récompense de la semaine réclamée.</p>
          ) : eventObjClaimable ? (
            <button
              type="button"
              onClick={handleClaimEventQuest}
              className="mt-2 w-full rounded-lg px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-85"
              style={{ backgroundColor: event.color }}
            >
              Réclamer la récompense
            </button>
          ) : (
            <p className="mt-2 text-xs text-slate-500">
              Remportez des missions pour progresser. Le compteur repart à zéro à la prochaine semaine ISO.
            </p>
          )}
        </div>
        {toast ? (
          <p className="mt-2 rounded-lg bg-slate-800/80 px-3 py-2 text-xs text-emerald-300">{toast}</p>
        ) : null}
      </section>

      {/* Calendrier lunaire */}
      <section
        className="rounded-2xl border bg-slate-900/60 p-4"
        style={{ borderColor: `${event.color}33` }}
      >
        <div className="flex items-baseline justify-between">
          <h3 className="text-sm font-semibold text-slate-200">Calendrier lunaire</h3>
          <span className="text-xs text-slate-500">semaines ISO à venir</span>
        </div>
        <ul className="mt-2 space-y-1">
          {calendarWindows.map((w, i) => (
            <li key={w.event.id + w.start} className="flex items-baseline justify-between text-xs">
              <span className="text-slate-300">
                {w.event.icon} {w.event.name}
                {i === 0 ? " (en cours)" : ""}
              </span>
              <span className="text-slate-500">
                du {fmtDay(w.start)} au {fmtDay(w.end - 86_400_000)}
              </span>
            </li>
          ))}
        </ul>
        <div className="mt-2 border-t pt-2" style={{ borderColor: `${event.color}1a` }}>
          {calendarConvergences.map((cw) => (
            <p key={cw.start} className="text-xs" style={{ color: `${event.color}b3` }}>
              {FIN_DE_MOIS_EVENT.icon} Convergence : du {fmtDay(cw.start)} au {fmtDay(cw.end - 86_400_000)}
            </p>
          ))}
        </div>
      </section>

      {/* Historique des événements */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h3 className="text-sm font-semibold text-slate-200">Historique des événements</h3>
        {eventHistory.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {eventHistory.map(({ event: ev, count }) => (
              <span
                key={ev!.id}
                className="rounded-full border px-2.5 py-1 text-xs text-slate-300"
                style={{ borderColor: `${ev!.color}55`, backgroundColor: `${ev!.color}1a` }}
              >
                {ev!.icon} {ev!.name} ×{count}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-500">
            Aucun objectif réclamé pour l'instant. Les événements vécus apparaîtront ici.
          </p>
        )}
      </section>

      {/* Statistiques des événements */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h3 className="text-sm font-semibold text-slate-200">Statistiques des événements</h3>
        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border border-slate-800 bg-slate-800/50 p-2">
            <p className="text-lg font-bold text-amber-300">{formatNumber(stats.totalClaims)}</p>
            <p className="text-[10px] text-slate-400">objectifs réclamés</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-800/50 p-2">
            <p className="text-lg font-bold text-emerald-400">{stats.participationPct} %</p>
            <p className="text-[10px] text-slate-400">
              participation ({stats.weeksActive > 0 ? `${stats.weeksActive} sem.` : "—"})
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-800/50 p-2">
            <p className="text-lg font-bold text-sky-300">
              {bestEvent ? `${bestEvent.icon} ×${stats.bestEventClaims}` : "—"}
            </p>
            <p className="text-[10px] text-slate-400">
              {bestEvent ? bestEvent.name.replace("Semaine ", "") : "meilleur événement"}
            </p>
          </div>
        </div>
        <svg
          viewBox="0 0 320 96"
          className="mt-3 w-full"
          role="img"
          aria-label="Objectifs d'événement réclamés par semaine ISO"
        >
          {stats.weekly.map((w, i) => {
            const barH = Math.round((w.claims / maxWeekly) * 56);
            return (
              <g key={w.week}>
                <rect
                  x={i * 40 + 8}
                  y={64 - barH}
                  width={24}
                  height={Math.max(2, barH)}
                  rx={3}
                  fill={w.claims > 0 ? "#fbbf24" : "#334155"}
                />
                {w.claims > 0 ? (
                  <text x={i * 40 + 20} y={60 - barH} textAnchor="middle" fontSize={8} fill="#fbbf24">
                    {w.claims}
                  </text>
                ) : null}
                <text x={i * 40 + 20} y={78} textAnchor="middle" fontSize={8} fill="#94a3b8">
                  {w.week.slice(5)}
                </text>
              </g>
            );
          })}
        </svg>
        <p className="text-[10px] text-slate-500">
          Objectifs réclamés par semaine ISO (huit dernières semaines). Le taux de participation compte les semaines
          avec au moins une réclamation depuis votre première réclamation.
        </p>
      </section>

      {/* Succès liés aux événements */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h3 className="text-sm font-semibold text-slate-200">Succès liés aux événements</h3>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {eventAchievements.map((a) => {
            const isUnlocked = save.achievements.unlocked.includes(a.id);
            const isClaimed = save.achievements.claimed.includes(a.id);
            return (
              <li
                key={a.id}
                className={
                  "rounded-xl p-3 ring-1 " +
                  (isUnlocked
                    ? "bg-amber-500/10 ring-amber-500/30"
                    : "bg-slate-800/50 opacity-70 ring-slate-700/50")
                }
              >
                <p className="text-sm font-medium">
                  <span className="mr-1.5" aria-hidden="true">{a.icon}</span>
                  {a.label}
                  {isClaimed && <span className="ml-2 text-[10px] text-emerald-400">✓ réclamé</span>}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">{a.description}</p>
                {isUnlocked && !isClaimed && (
                  <button
                    type="button"
                    onClick={() => {
                      const r = actions.claimAchievementById(a.id);
                      if (r) {
                        playAchievementSfx();
                        showToast(
                          `Succès « ${a.label} » : +${formatNumber(r.exp)} exp, +${formatNumber(r.ryo)} ryō` +
                            (r.fragments > 0 ? `, +${formatNumber(r.fragments)} fragments` : "") +
                            "."
                        );
                      }
                    }}
                    className="mt-2 w-full rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
                  >
                    Réclamer (+{formatNumber(a.rewards.exp)} exp
                    {a.rewards.ryo > 0 ? `, +${formatNumber(a.rewards.ryo)} ryō` : ""}
                    {a.rewards.fragments > 0 ? `, +${formatNumber(a.rewards.fragments)} frag.` : ""})
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
