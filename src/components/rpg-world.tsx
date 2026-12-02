/**
 * Monde RPG : carte interactive du village, objectifs de bâtiments
 * et quêtes PNJ déverrouillées par niveau.
 */

import { useMemo, useState } from "react";
import type { UseGameProgress } from "../hooks/use-game-progress.ts";
import { ART } from "../assets/art.ts";
import {
  dailyProgress,
  dailyQuestsFor,
  rollDailies,
} from "../lib/dailies.ts";
import {
  canClaimStreak,
  rollStreak,
  streakRewardFor,
  STREAK_REWARDS,
} from "../lib/streak.ts";
import {
  activeEventFor,
  eventObjectiveRewards,
  eventQuestProgress,
  eventRewardBonusPct,
  FIN_DE_MOIS_EVENT,
  msUntilActiveEventEnd,
  msUntilSpecialEventStart,
  rollEventQuest,
  specialEventActive,
  upcomingConvergenceWindows,
  upcomingEventWindows,
} from "../lib/events.ts";
import { weekKeyOf } from "../lib/guild-quest.ts";
import {
  STORY_CHAPTERS,
  STORY_QUESTS,
  isStoryQuestComplete,
  storyChapterProgress,
  storyQuestAvailability,
  storyQuestProgress,
} from "../lib/story-chapters.ts";
import { craftStatBonusPct } from "../lib/seal-craft.ts";
import { playClaimSfx } from "../lib/sfx.ts";
import { eventBackdropDataUri } from "../assets/event-art.ts";
import {
  BUILDINGS,
  NPC_QUESTS,
  buildingObjective,
  findBuilding,
  questAvailability,
  questProgress,
  questRewardPreview,
  rankForLevel,
  nextRank,
  expToNextLevel,
  computeStats,
  type BuildingId,
  type NpcQuest,
} from "../lib/rpg.ts";

const BUILDING_ICONS: Record<BuildingId, { glyph: string; color: string }> = {
  dojo: { glyph: " 道", color: "#f87171" },
  "tour-missions": { glyph: " 任", color: "#60a5fa" },
  bibliotheque: { glyph: " 巻", color: "#a78bfa" },
  forge: { glyph: " 鍛", color: "#fb923c" },
  echoppe: { glyph: " 市", color: "#34d399" },
  sanctuaire: { glyph: " 社", color: "#c084fc" },
};

function formatNumber(n: number): string {
  return n.toLocaleString("fr-FR");
}

export default function RpgWorld({ game }: { game: UseGameProgress }) {
  const { save, effects, actions } = game;
  const [selected, setSelected] = useState<BuildingId | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const rank = rankForLevel(save.player.level);
  const upcoming = nextRank(save.player.level);
  const expInfo = expToNextLevel(save.player);
  const stats = computeStats(
    save.player,
    save.equipment.equipped,
    save.equipment.levels,
    save.prestige.seals,
    craftStatBonusPct(save.craft)
  );
  const building = selected ? findBuilding(selected) : null;
  const now = Date.now();
  const dailies = rollDailies(save.dailies, save.quests.counters, now);
  const todayQuests = dailyQuestsFor(now);
  const streak = rollStreak(save.streak, now);
  const streakReward = streakRewardFor(streak.count);
  const streakClaimable = canClaimStreak(streak, now);
  const cycleLen = STREAK_REWARDS.length;
  const streakDayInCycle = ((streak.count - 1) % cycleLen + cycleLen) % cycleLen + 1;
  const event = activeEventFor(now);
  const eventDaysLeft = Math.max(1, Math.ceil(msUntilActiveEventEnd(now) / 86_400_000));
  const eventFinDeMois = specialEventActive(now);
  const convergenceInMs = msUntilSpecialEventStart(now);
  const convergenceDaysLeft =
    convergenceInMs === null ? null : Math.max(1, Math.ceil(convergenceInMs / 86_400_000));
  const convergenceAnnounce =
    !eventFinDeMois && convergenceInMs !== null && convergenceInMs <= 7 * 86_400_000;
  const calendarWindows = upcomingEventWindows(now, 4);
  const calendarConvergences = upcomingConvergenceWindows(now, 2);
  const fmtDay = (t: number) =>
    new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  const eventObjRewards = eventObjectiveRewards(event.objective, save.player.level);
  const eventRank = rankForLevel(save.player.level);
  const eventRankPct = eventRewardBonusPct(save.player.level);
  const eventQuest = rollEventQuest(save.eventQuest, save.quests.counters.victoires, now);
  const eventObjDone = eventQuestProgress(event, eventQuest, save.quests.counters.victoires);
  const eventObjClaimable = eventObjDone >= event.objective.amount && !eventQuest.claimed;
  const handleClaimEventQuest = () => {
    const rewards = actions.claimEventQuest();
    if (rewards) {
      playClaimSfx();
      showToast(`Objectif « ${event.name} » accompli : +${formatNumber(rewards.exp)} exp, +${formatNumber(rewards.ryo)} ryō, +${formatNumber(rewards.fragments)} fragments !`);
    }
  };

  const questsByBuilding = useMemo(() => {
    const map = new Map<BuildingId, NpcQuest[]>();
    for (const q of NPC_QUESTS) {
      const list = map.get(q.buildingId) ?? [];
      list.push(q);
      map.set(q.buildingId, list);
    }
    return map;
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const objective = building
    ? buildingObjective(
        building,
        save.buildings.levels[building.id] ?? 0,
        save.buildings.expInvested[building.id] ?? 0
      )
    : null;

  const handleUpgrade = () => {
    if (!building || !objective) return;
    if (save.player.level < building.unlockLevel) {
      showToast(`${building.name} se déverrouille au niveau ${building.unlockLevel}.`);
      return;
    }
    if (objective.targetLevel === null) {
      showToast(`${building.name} est déjà au niveau maximum.`);
      return;
    }
    const invested = save.buildings.expInvested[building.id] ?? 0;
    if (invested < (objective.expObjective ?? 0)) {
      showToast(`Objectif d'expérience incomplet : ${formatNumber(invested)}/${formatNumber(objective.expObjective ?? 0)} exp.`);
      return;
    }
    if (save.player.ryo < (objective.cost ?? 0)) {
      showToast(`Ryō insuffisants : ${formatNumber(objective.cost ?? 0)} requis.`);
      return;
    }
    if (actions.upgradeBuilding(building.id)) {
      showToast(`${building.name} passe au niveau ${objective.targetLevel} !`);
    }
  };

  const handleClaim = (quest: NpcQuest) => {
    if (actions.claimQuestById(quest.id)) {
      const r = questRewardPreview(quest, effects.questRewardMultiplier);
      showToast(
        `Quête « ${quest.title} » terminée : +${formatNumber(r.exp)} exp, +${formatNumber(r.ryo)} ryō${r.fragments ? `, +${r.fragments} fragments` : ""}${r.itemId ? ", objet obtenu" : ""}.`
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* Le village au crépuscule */}
      <section className="overflow-hidden rounded-2xl border border-slate-800">
        <img
          src={ART.village}
          alt="Le village au crépuscule"
          className="h-36 w-full object-cover sm:h-48"
        />
      </section>
      {/* Bandeau d'état */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <p className="text-xs text-slate-400">Rang</p>
          <p className="mt-1 font-semibold" style={{ color: rank.color }}>
            {rank.name}
            {upcoming && (
              <span className="ml-2 text-xs font-normal text-slate-500">
                → {upcoming.name} (niv. {upcoming.minLevel})
              </span>
            )}
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <p className="text-xs text-slate-400">Niveau {save.player.level}</p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-amber-500 transition-all duration-500"
              style={{ width: `${Math.min(100, (expInfo.current / expInfo.needed) * 100)}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {formatNumber(expInfo.current)} / {formatNumber(expInfo.needed)} exp
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <p className="text-xs text-slate-400">Ryō</p>
          <p className="mt-1 font-semibold text-amber-300">{formatNumber(save.player.ryo)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <p className="text-xs text-slate-400">Statistiques</p>
          <p className="mt-1 text-xs leading-5 text-slate-300">
            FOR {stats.force} · AGI {stats.agilite} · CHA {stats.chakra} · END {stats.endurance}
          </p>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-5">
        {/* Carte interactive du village */}
        <section className="lg:col-span-3 rounded-2xl border border-slate-800 bg-slate-900/40 p-4">
          <h2 className="mb-3 text-lg font-semibold">Village caché</h2>
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-slate-700">
            {/* Illustration du village : viewBox 4:3 alignée sur le cadre,
                aucune déformation quel que soit l'écran (cadrage corrigé). */}
            <svg
              viewBox="0 0 400 300"
              className="absolute inset-0 h-full w-full"
              preserveAspectRatio="xMidYMid meet"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#1e1b4b" />
                  <stop offset="0.6" stopColor="#0f172a" />
                  <stop offset="1" stopColor="#020617" />
                </linearGradient>
                <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#14532d" stopOpacity="0.55" />
                  <stop offset="1" stopColor="#052e16" stopOpacity="0.25" />
                </linearGradient>
              </defs>
              <rect width="400" height="300" fill="url(#sky)" />
              {/* Lune et étoiles */}
              <circle cx="330" cy="52" r="22" fill="#fef3c7" fillOpacity="0.9" />
              <circle cx="338" cy="46" r="20" fill="#0f172a" fillOpacity="0.92" />
              <circle cx="60" cy="40" r="1.4" fill="#e2e8f0" fillOpacity="0.8" />
              <circle cx="120" cy="28" r="1" fill="#e2e8f0" fillOpacity="0.6" />
              <circle cx="200" cy="55" r="1.2" fill="#e2e8f0" fillOpacity="0.7" />
              <circle cx="280" cy="24" r="1" fill="#e2e8f0" fillOpacity="0.5" />
              <circle cx="352" cy="100" r="1.1" fill="#e2e8f0" fillOpacity="0.6" />
              {/* Montagnes lointaines et proches */}
              <path d="M0 150 L80 78 L160 150 Z" fill="#1e293b" />
              <path d="M120 152 L210 66 L300 152 Z" fill="#172033" />
              <path d="M240 150 L330 88 L400 150 Z" fill="#1e293b" />
              <rect y="150" width="400" height="150" fill="url(#ground)" />
              {/* Torii à l'entrée du village */}
              <g stroke="#b91c1c" strokeWidth="5" fill="none">
                <path d="M150 208 L146 176 L254 176 L250 208" />
                <path d="M140 176 L260 176" strokeWidth="7" />
                <path d="M156 196 L244 196" />
              </g>
              {/* Pagodes d'ambiance */}
              <g fill="#0f172a" fillOpacity="0.9">
                <path d="M300 208 L300 176 L316 168 L332 176 L332 208 Z" />
                <path d="M304 176 L304 158 L328 158 L328 176 Z" />
                <path d="M56 214 L56 190 L68 184 L80 190 L80 214 Z" />
              </g>
              {/* Sapins */}
              <g fill="#052e16" fillOpacity="0.9">
                <path d="M36 216 L44 192 L52 216 Z" />
                <path d="M352 214 L360 190 L368 214 Z" />
                <path d="M374 220 L381 202 L388 220 Z" />
              </g>
              {/* Rivière */}
              <path
                d="M0 246 C80 232 140 262 210 250 C280 238 340 268 400 252 L400 300 L0 300 Z"
                fill="#0c4a6e"
                fillOpacity="0.35"
              />
              {/* Chemins reliant les bâtiments */}
              <path
                d="M96 90 L248 66 L320 165 L160 204 L56 216 Z"
                fill="none"
                stroke="#3f4b63"
                strokeWidth="2"
                strokeDasharray="6 5"
              />
              <ellipse cx="200" cy="144" rx="152" ry="92" fill="none" stroke="#334155" strokeWidth="1" />
            </svg>

            {BUILDINGS.map((b) => {
              const level = save.buildings.levels[b.id] ?? 0;
              const locked = save.player.level < b.unlockLevel;
              const hasQuest = (questsByBuilding.get(b.id) ?? []).some((q) => {
                const av = questAvailability(q, save.player, save.quests);
                return av.status === "available" || av.status === "active";
              });
              const icon = BUILDING_ICONS[b.id];
              return (
                <button
                  key={b.id}
                  onClick={() => {
                    setSelected(b.id);
                    if (locked) showToast(`${b.name} se déverrouille au niveau ${b.unlockLevel}.`);
                  }}
                  title={`${b.name} (niveau ${level})`}
                  className={
                    "group absolute -translate-x-1/2 -translate-y-1/2 rounded-xl px-3 py-2 text-left transition-all duration-200 hover:scale-110 " +
                    (selected === b.id
                      ? "bg-slate-800 ring-2 ring-amber-400"
                      : "bg-slate-800/70 hover:bg-slate-800") +
                    (locked ? " opacity-50" : "")
                  }
                  style={{ left: `${b.position.x}%`, top: `${b.position.y}%` }}
                >
                  <span className="text-lg" style={{ color: icon.color }}>
                    {icon.glyph}
                  </span>
                  <span className="ml-1.5 hidden max-w-[90px] truncate text-xs font-medium sm:inline">
                    {b.name}
                  </span>
                  {level > 0 && (
                    <span className="ml-1 rounded bg-slate-700 px-1 text-[10px] text-amber-300">niv. {level}</span>
                  )}
                  {locked && <span className="absolute -right-1 -top-1 text-[10px]">🔒</span>}
                  {hasQuest && (
                    <span className="absolute -right-1.5 -top-1.5 h-3 w-3 animate-ping rounded-full bg-amber-400" />
                  )}
                </button>
              );
            })}

            <p className="absolute bottom-2 left-3 text-[11px] text-slate-400/80">
              Touchez un bâtiment pour voir ses objectifs et ses quêtes.
            </p>
          </div>
        </section>

        {/* Panneau du bâtiment sélectionné */}
        <section className="lg:col-span-2 space-y-4">
          {/* Scénario à chapitres */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
            <div className="flex items-baseline justify-between">
              <h4 className="text-sm font-medium text-slate-200">📖 Chronique du village</h4>
              <span className="text-[11px] text-slate-500">
                {save.story.claimed.length}/{STORY_QUESTS.length} quêtes
              </span>
            </div>
            <div className="mt-2 space-y-2">
              {STORY_CHAPTERS.map((chapter) => {
                const prog = storyChapterProgress(chapter, save.story);
                return (
                  <div key={chapter.id} className="rounded-xl bg-slate-800/50 p-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-200">{chapter.title}</p>
                      <span className="text-[11px] text-slate-500">
                        {prog.done}/{prog.total}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">{chapter.summary}</p>
                    <ul className="mt-2 space-y-1.5">
                      {chapter.quests.map((q) => {
                        const av = storyQuestAvailability(q, save.story, save.player.level);
                        const progress =
                          av.status === "active" ? storyQuestProgress(q, save.story, save.quests.counters) : 0;
                        const complete =
                          av.status === "active" && isStoryQuestComplete(q, save.story, save.quests.counters);
                        return (
                          <li key={q.id} className="rounded-lg bg-slate-900/60 p-2">
                            <div className="flex items-baseline justify-between gap-2">
                              <p className="text-xs font-medium text-slate-200">
                                {av.status === "completed" ? "✓" : "•"} {q.title}
                              </p>
                              {av.status === "active" && (
                                <span className="text-[11px] text-slate-500">
                                  {formatNumber(progress)}/{formatNumber(q.objective.amount)}
                                </span>
                              )}
                            </div>
                            {av.status === "active" && (
                              <p className="mt-1 text-[11px] text-slate-400">{q.narrative}</p>
                            )}
                            {av.status === "available" && (
                              <div className="mt-1.5 flex items-center justify-between gap-2">
                                <p className="text-[11px] text-slate-500">
                                  {q.objective.label} · +{formatNumber(q.rewards.exp)} exp, +
                                  {formatNumber(q.rewards.ryo)} ryō, +{q.rewards.fragments} frag.
                                </p>
                                <button
                                  onClick={() => {
                                    actions.startStoryQuest(q.id);
                                    showToast("Scénario commencé : « " + q.title + " ».");
                                  }}
                                  className="shrink-0 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-500 transition-colors"
                                >
                                  Commencer
                                </button>
                              </div>
                            )}
                            {complete && (
                              <div className="mt-1.5 flex items-center justify-between gap-2">
                                <p className="text-[11px] text-emerald-300">Objectif atteint !</p>
                                <button
                                  onClick={() => {
                                    const r = actions.claimStoryQuest(q.id);
                                    if (r) {
                                      playClaimSfx();
                                      showToast(
                                        "« " +
                                        q.title +
                                        " » : +" +
                                        formatNumber(r.exp) +
                                        " exp, +" +
                                        formatNumber(r.ryo) +
                                        " ryō, +" +
                                        formatNumber(r.fragments) +
                                        " fragments !"
                                      );
                                    }
                                  }}
                                  className="shrink-0 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400 transition-colors"
                                >
                                  Réclamer
                                </button>
                              </div>
                            )}
                            {av.status === "locked" && (
                              <p className="mt-1 text-[11px] text-slate-600">
                                {av.reason === "niveau"
                                  ? "Niveau " + chapter.unlockLevel + " requis."
                                  : "Poursuivez la chronique dans l'ordre."}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
          {/* Événement hebdomadaire */}
          <div
            className="rounded-2xl border bg-cover bg-center p-4"
            style={{
              borderColor: `${event.color}4d`,
              backgroundImage: `url("${eventBackdropDataUri(event.color, event.icon)}"), linear-gradient(to bottom right, ${event.color}26, rgba(15, 23, 42, 0.6))`,
            }}
          >
            <div className="flex items-baseline justify-between">
              <h4 className="text-sm font-medium text-slate-200">
                {event.icon} {event.name}
              </h4>
              <span className="text-[11px]" style={{ color: `${event.color}cc` }}>{weekKeyOf(now)}</span>
            </div>
            <p className="mt-1 text-xs text-slate-400">{event.description}</p>
            <p className="mt-1 text-[11px] text-slate-500">
              Se termine dans {eventDaysLeft} jour{eventDaysLeft > 1 ? "s" : ""} ({eventFinDeMois ? "fin du mois" : "fin de la semaine ISO"}).
            </p>
            {convergenceAnnounce && convergenceDaysLeft !== null ? (
              <p className="mt-1 text-[11px]" style={{ color: `${event.color}b3` }}>
                {FIN_DE_MOIS_EVENT.icon} {FIN_DE_MOIS_EVENT.name} : dans {convergenceDaysLeft} jour{convergenceDaysLeft > 1 ? "s" : ""} (à partir du{" "}
                {new Date(now + (convergenceInMs ?? 0)).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}).
              </p>
            ) : null}
            <div
              className="mt-3 rounded-xl border bg-slate-900/60 p-3"
              style={{ borderColor: `${event.color}33` }}
            >
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-medium text-slate-300">Objectif hebdomadaire</span>
                <span className="text-[11px]" style={{ color: `${event.color}cc` }}>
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
              <p className="mt-2 text-[11px] text-slate-400">
                Récompense de rang {eventRank.name} (+{eventRankPct} %) : +{formatNumber(eventObjRewards.exp)} exp, +{formatNumber(eventObjRewards.ryo)} ryō, +{formatNumber(eventObjRewards.fragments)} fragments.
              </p>
              {eventQuest.claimed ? (
                <p className="mt-2 text-[11px] font-semibold text-emerald-400">Récompense de la semaine réclamée.</p>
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
                <p className="mt-2 text-[11px] text-slate-500">
                  Remportez des missions pour progresser. Le compteur repart à zéro à la prochaine semaine ISO.
                </p>
              )}
            </div>
            <div
              className="mt-3 rounded-xl border bg-slate-900/60 p-3"
              style={{ borderColor: `${event.color}33` }}
            >
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-medium text-slate-300">Calendrier lunaire</span>
                <span className="text-[11px] text-slate-500">semaines ISO à venir</span>
              </div>
              <ul className="mt-2 space-y-1">
                {calendarWindows.map((w2, i) => (
                  <li key={w2.event.id + w2.start} className="flex items-baseline justify-between text-[11px]">
                    <span className="text-slate-300">
                      {w2.event.icon} {w2.event.name}
                      {i === 0 ? " (en cours)" : ""}
                    </span>
                    <span className="text-slate-500">
                      du {fmtDay(w2.start)} au {fmtDay(w2.end - 86_400_000)}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 border-t pt-2" style={{ borderColor: `${event.color}1a` }}>
                {calendarConvergences.map((cw) => (
                  <p key={cw.start} className="text-[11px]" style={{ color: `${event.color}b3` }}>
                    {FIN_DE_MOIS_EVENT.icon} Convergence : du {fmtDay(cw.start)} au {fmtDay(cw.end - 86_400_000)}
                  </p>
                ))}
              </div>
            </div>
          </div>
          {/* Série de connexion */}
          <div className="rounded-2xl border border-orange-500/30 bg-gradient-to-br from-orange-950/50 to-slate-900/60 p-4">
            <div className="flex items-baseline justify-between">
              <h4 className="text-sm font-medium text-slate-200">🔥 Série de connexion</h4>
              <span className="text-[11px] font-semibold text-orange-300">
                Jour {streak.count} — cycle {streakDayInCycle}/7
              </span>
            </div>
            <div className="mt-2 flex gap-1.5">
              {STREAK_REWARDS.map((r) => (
                <span
                  key={r.day}
                  title={`Jour ${r.day} : +${r.exp} exp, +${r.ryo} ryō${r.fragments > 0 ? `, +${r.fragments} frag.` : ""}`}
                  className={
                    "h-2 flex-1 rounded-full transition-colors " +
                    (r.day <= streakDayInCycle
                      ? "bg-gradient-to-r from-orange-400 to-amber-400"
                      : "bg-slate-700")
                  }
                />
              ))}
            </div>
            {streakClaimable ? (
              <button
                onClick={() => {
                  const r = actions.claimStreak();
                  if (r) {
                    playClaimSfx();
                    showToast(
                      `Bonus de connexion : +${formatNumber(r.exp)} exp, +${formatNumber(r.ryo)} ryō` +
                        (r.fragments > 0 ? `, +${r.fragments} fragments` : "") +
                        " !"
                    );
                  }
                }}
                className="mt-2.5 w-full rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-orange-400 transition-colors"
              >
                Réclamer le bonus du jour (+{formatNumber(streakReward.exp)} exp, +{formatNumber(streakReward.ryo)} ryō
                {streakReward.fragments > 0 ? `, +${streakReward.fragments} frag.` : ""})
              </button>
            ) : (
              <p className="mt-2.5 text-xs text-emerald-400">
                ✓ Bonus du jour réclamé — revenez demain pour poursuivre la série !
              </p>
            )}
          </div>
          {/* Quêtes du jour */}
          <div className="rounded-2xl border border-amber-500/25 bg-slate-900/60 p-4">
            <div className="flex items-baseline justify-between">
              <h4 className="text-sm font-medium text-slate-200">☀️ Quêtes du jour</h4>
              <span className="text-[11px] text-slate-500">{dailies.dateKey}</span>
            </div>
            <ul className="mt-2 space-y-2">
              {todayQuests.map((q) => {
                const prog = dailyProgress(q, dailies, save.quests.counters);
                const done = prog >= q.amount;
                const claimed = dailies.claimed.includes(q.id);
                return (
                  <li key={q.id} className="rounded-lg bg-slate-800/50 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium">
                          {q.label}
                          {claimed && (
                            <span className="ml-2 text-xs text-emerald-400">✓ réclamée</span>
                          )}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">{q.description}</p>
                      </div>
                      <span className="whitespace-nowrap text-[11px] text-slate-500">
                        {prog}/{q.amount}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-700">
                      <div
                        className={
                          "h-full rounded-full transition-all duration-500 " +
                          (done
                            ? "bg-gradient-to-r from-amber-400 to-orange-400"
                            : "bg-slate-500")
                        }
                        style={{ width: `${Math.min(100, (prog / q.amount) * 100)}%` }}
                      />
                    </div>
                    {done && !claimed && (
                      <button
                        onClick={() => {
                          const r = actions.claimDailyById(q.id);
                          if (r) {
                            showToast(
                              `Quête « ${q.label} » : +${formatNumber(r.exp)} exp, +${formatNumber(r.ryo)} ryō` +
                                (r.fragments > 0 ? `, +${r.fragments} fragments` : "") +
                                "."
                            );
                          }
                        }}
                        className="mt-2 w-full rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
                      >
                        Réclamer (+{formatNumber(q.rewards.exp)} exp, +{formatNumber(q.rewards.ryo)} ryō
                        {q.rewards.fragments > 0 ? `, +${q.rewards.fragments} frag.` : ""})
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
          {building && objective ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 animate-fade-in">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-semibold">{building.name}</h3>
                  <p className="text-xs text-slate-400">
                    {building.npc.name} — {building.npc.role}
                  </p>
                </div>
                <span className="rounded bg-slate-800 px-2 py-1 text-xs text-amber-300">
                  Niveau {save.buildings.levels[building.id] ?? 0}
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-300">{building.description}</p>

              {save.player.level < building.unlockLevel ? (
                <p className="mt-4 rounded-lg bg-slate-800/60 px-3 py-2 text-sm text-slate-400">
                  Verrouillé : atteignez le niveau {building.unlockLevel}.
                </p>
              ) : (
                <div className="mt-4">
                  <h4 className="text-sm font-medium text-slate-200">Objectif de progression</h4>
                  {objective.targetLevel === null ? (
                    <p className="mt-2 text-sm text-emerald-400">Niveau maximum atteint.</p>
                  ) : (
                    <>
                      <div className="mt-2 space-y-2 text-sm">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Exp investie</span>
                          <span>
                            {formatNumber(save.buildings.expInvested[building.id] ?? 0)} /{" "}
                            {formatNumber(objective.expObjective ?? 0)}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full bg-sky-500 transition-all duration-500"
                            style={{
                              width: `${Math.min(
                                100,
                                ((save.buildings.expInvested[building.id] ?? 0) /
                                  Math.max(1, objective.expObjective ?? 1)) *
                                  100
                              )}%`,
                            }}
                          />
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Coût</span>
                          <span className={save.player.ryo < (objective.cost ?? 0) ? "text-rose-400" : "text-amber-300"}>
                            {formatNumber(objective.cost ?? 0)} ryō
                          </span>
                        </div>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <button
                          onClick={() => {
                            actions.investBuildingExp(building.id, 50);
                            actions.addExp(0); // le compteur s'actualise via les gains
                          }}
                          className="flex-1 rounded-lg bg-sky-600 px-3 py-2 text-sm font-medium hover:bg-sky-500 transition-colors"
                        >
                          Entraîner (+50 exp)
                        </button>
                        <button
                          onClick={handleUpgrade}
                          className="flex-1 rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
                        >
                          Améliorer (niv. {objective.targetLevel})
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Quêtes PNJ du bâtiment */}
              <div className="mt-5">
                <h4 className="text-sm font-medium text-slate-200">Quêtes</h4>
                <ul className="mt-2 space-y-2">
                  {(questsByBuilding.get(building.id) ?? []).map((q) => (
                    <QuestRow key={q.id} quest={q} game={game} onClaim={handleClaim} onToast={showToast} />
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/40 p-6 text-center text-sm text-slate-400">
              Sélectionnez un bâtiment sur la carte pour afficher ses objectifs et ses quêtes.
            </div>
          )}

          {/* Journal des quêtes global */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
            <h4 className="text-sm font-medium text-slate-200">Journal des quêtes</h4>
            <ul className="mt-2 space-y-1.5 text-xs">
              {NPC_QUESTS.filter((q) => {
                const av = questAvailability(q, save.player, save.quests);
                return av.status !== "locked";
              }).map((q) => {
                const av = questAvailability(q, save.player, save.quests);
                const progress =
                  av.status === "active" || av.status === "completed"
                    ? questProgress(q, save.quests)
                    : 0;
                return (
                  <li key={q.id} className="flex items-center justify-between gap-2">
                    <span className="truncate text-slate-300">
                      {av.status === "completed" ? "✓" : "•"} {q.title}
                    </span>
                    {av.status === "active" && (
                      <span className="text-slate-500">
                        {formatNumber(progress)}/{formatNumber(q.objective.amount)}
                      </span>
                    )}
                  </li>
                );
              })}
              {NPC_QUESTS.every((q) => questAvailability(q, save.player, save.quests).status === "locked") && (
                <li className="text-slate-500">Aucune quête disponible : montez en niveau.</li>
              )}
            </ul>
          </div>
        </section>
      </div>

      {toast && (
        <div className="fixed bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-xl bg-slate-800 px-4 py-2.5 text-sm shadow-lg ring-1 ring-slate-700 animate-fade-in">
          {toast}
        </div>
      )}
    </div>
  );
}

function QuestRow({
  quest,
  game,
  onClaim,
  onToast,
}: {
  quest: NpcQuest;
  game: UseGameProgress;
  onClaim: (q: NpcQuest) => void;
  onToast: (msg: string) => void;
}) {
  const { save, effects, actions } = game;
  const av = questAvailability(quest, save.player, save.quests);
  const progress = questProgress(quest, save.quests);
  const rewards = questRewardPreview(quest, effects.questRewardMultiplier);

  return (
    <li className="rounded-lg bg-slate-800/50 p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-medium">
            {quest.title}
            {av.status === "completed" && <span className="ml-2 text-emerald-400 text-xs">terminée</span>}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">{quest.description}</p>
        </div>
        {av.status === "locked" && (
          <span className="whitespace-nowrap rounded bg-slate-700 px-2 py-0.5 text-[10px] text-slate-300">
            {av.reason === "niveau" ? `Niv. ${quest.unlockLevel}` : "Prérequis"}
          </span>
        )}
      </div>

      {av.status === "active" && (
        <div className="mt-2">
          <div className="flex justify-between text-[11px] text-slate-400">
            <span>{quest.objective.label}</span>
            <span>
              {formatNumber(Math.min(progress, quest.objective.amount))}/{formatNumber(quest.objective.amount)}
            </span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-700">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-500"
              style={{ width: `${Math.min(100, (progress / quest.objective.amount) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {av.status === "available" && (
        <button
          onClick={() => {
            actions.startQuestById(quest.id);
            onToast(`Quête acceptée : « ${quest.title} ».`);
          }}
          className="mt-2 w-full rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-600 transition-colors"
        >
          Accepter
        </button>
      )}

      {av.status === "active" && progress >= quest.objective.amount && (
        <button
          onClick={() => onClaim(quest)}
          className="mt-2 w-full rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold hover:bg-emerald-500 transition-colors"
        >
          Réclamer (+{formatNumber(rewards.exp)} exp, +{formatNumber(rewards.ryo)} ryō
          {rewards.fragments ? `, +${rewards.fragments} frag.` : ""})
        </button>
      )}

      {av.status === "locked" && av.reason === "prerequis" && (
        <button
          onClick={() => onToast("Terminez d'abord la quête requise.")}
          className="mt-2 w-full rounded-lg bg-slate-700/60 px-3 py-1.5 text-xs text-slate-400"
        >
          Quête requise non terminée
        </button>
      )}
    </li>
  );
}
