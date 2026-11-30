/**
 * Monde RPG : carte interactive du village, objectifs de bâtiments
 * et quêtes PNJ déverrouillées par niveau.
 */

import { useMemo, useState } from "react";
import type { UseGameProgress } from "../hooks/use-game-progress.ts";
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
  const stats = computeStats(save.player, save.equipment.equipped);
  const building = selected ? findBuilding(selected) : null;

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
        `Quête « ${quest.title} » terminée : +${formatNumber(r.exp)} exp, +${formatNumber(r.ryo)} ryō${r.itemId ? ", objet obtenu" : ""}.`
      );
    }
  };

  return (
    <div className="space-y-4">
      {/* Bandeau d'état */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <p className="text-xs text-slate-400">🎖️ Rang</p>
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
          <p className="text-xs text-slate-400">⭐ Niveau {save.player.level}</p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400 transition-all duration-500"
              style={{ width: `${Math.min(100, (expInfo.current / expInfo.needed) * 100)}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {formatNumber(expInfo.current)} / {formatNumber(expInfo.needed)} exp
          </p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <p className="text-xs text-slate-400">🪙 Ryō</p>
          <p className="mt-1 font-semibold text-amber-300">{formatNumber(save.player.ryo)}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3">
          <p className="text-xs text-slate-400">💪 Statistiques</p>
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
                  <stop offset="0.55" stopColor="#111736" />
                  <stop offset="0.8" stopColor="#0f172a" />
                  <stop offset="1" stopColor="#020617" />
                </linearGradient>
                <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#14532d" stopOpacity="0.55" />
                  <stop offset="1" stopColor="#052e16" stopOpacity="0.25" />
                </linearGradient>
                <radialGradient id="moon-halo" cx="0.5" cy="0.5" r="0.5">
                  <stop offset="0" stopColor="#fef3c7" stopOpacity="0.55" />
                  <stop offset="1" stopColor="#fef3c7" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="torii-g" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#ef4444" />
                  <stop offset="1" stopColor="#991b1b" />
                </linearGradient>
                <radialGradient id="lantern-g" cx="0.5" cy="0.4" r="0.6">
                  <stop offset="0" stopColor="#fde68a" />
                  <stop offset="1" stopColor="#f59e0b" />
                </radialGradient>
              </defs>
              <rect width="400" height="300" fill="url(#sky)" />
              {/* Étoiles scintillantes */}
              <g fill="#e2e8f0">
                <circle cx="60" cy="40" r="1.4" fillOpacity="0.8" className="animate-twinkle" />
                <circle cx="120" cy="28" r="1" fillOpacity="0.6" className="animate-twinkle" style={{ animationDelay: "0.7s" }} />
                <circle cx="200" cy="55" r="1.2" fillOpacity="0.7" className="animate-twinkle" style={{ animationDelay: "1.4s" }} />
                <circle cx="280" cy="24" r="1" fillOpacity="0.5" className="animate-twinkle" style={{ animationDelay: "2.1s" }} />
                <circle cx="352" cy="100" r="1.1" fillOpacity="0.6" className="animate-twinkle" style={{ animationDelay: "1s" }} />
                <circle cx="24" cy="80" r="1" fillOpacity="0.5" className="animate-twinkle" style={{ animationDelay: "2.6s" }} />
                <circle cx="160" cy="16" r="0.9" fillOpacity="0.6" className="animate-twinkle" style={{ animationDelay: "0.3s" }} />
                <circle cx="238" cy="42" r="0.8" fillOpacity="0.5" className="animate-twinkle" style={{ animationDelay: "1.9s" }} />
              </g>
              {/* Étoile filante */}
              <g className="animate-drift" style={{ animationDuration: "9s" }}>
                <line x1="0" y1="30" x2="26" y2="38" stroke="#ffffff" strokeOpacity="0.7" strokeWidth="1.4" strokeLinecap="round" />
              </g>
              {/* Lune et halo */}
              <circle cx="330" cy="52" r="34" fill="url(#moon-halo)" />
              <circle cx="330" cy="52" r="20" fill="#fef3c7" fillOpacity="0.95" />
              <circle cx="338" cy="46" r="18" fill="#111736" fillOpacity="0.9" />
              {/* Nuages dérivants */}
              <g fill="#334155" fillOpacity="0.5">
                <g className="animate-drift" style={{ animationDuration: "34s" }}>
                  <ellipse cx="0" cy="66" rx="34" ry="9" />
                  <ellipse cx="22" cy="60" rx="22" ry="8" />
                </g>
                <g className="animate-drift" style={{ animationDuration: "47s", animationDelay: "-20s" }}>
                  <ellipse cx="0" cy="96" rx="28" ry="7" />
                  <ellipse cx="18" cy="91" rx="18" ry="6" />
                </g>
              </g>
              {/* Montagnes lointaines avec cimes enneigées */}
              <path d="M0 150 L80 78 L160 150 Z" fill="#1e293b" />
              <path d="M80 78 L94 96 L66 96 Z" fill="#e2e8f0" fillOpacity="0.5" />
              <path d="M120 152 L210 66 L300 152 Z" fill="#172033" />
              <path d="M210 66 L226 86 L194 86 Z" fill="#e2e8f0" fillOpacity="0.45" />
              <path d="M240 150 L330 88 L400 150 Z" fill="#1e293b" />
              <path d="M330 88 L342 102 L318 102 Z" fill="#e2e8f0" fillOpacity="0.5" />
              <rect y="150" width="400" height="150" fill="url(#ground)" />
              {/* Torii à l'entrée du village */}
              <g stroke="url(#torii-g)" strokeWidth="5" fill="none" strokeLinecap="round">
                <path d="M150 208 L146 176 L254 176 L250 208" />
                <path d="M140 172 L260 172" strokeWidth="7" />
                <path d="M156 196 L244 196" />
              </g>
              {/* Pagodes d'ambiance avec fenêtres allumées */}
              <g fill="#0f172a" fillOpacity="0.92">
                <path d="M300 208 L300 176 L316 168 L332 176 L332 208 Z" />
                <path d="M304 176 L304 158 L328 158 L328 176 Z" />
                <path d="M56 214 L56 190 L68 184 L80 190 L80 214 Z" />
              </g>
              <g fill="#fbbf24" className="animate-glow">
                <rect x="310" y="186" width="4" height="6" rx="1" />
                <rect x="316" y="186" width="4" height="6" rx="1" />
                <rect x="63" y="196" width="3.5" height="5" rx="1" />
              </g>
              {/* Sapins */}
              <g fill="#052e16" fillOpacity="0.9">
                <path d="M36 216 L44 192 L52 216 Z" />
                <path d="M40 208 L44 196 L48 208 Z" fill="#0b3d20" />
                <path d="M352 214 L360 190 L368 214 Z" />
                <path d="M374 220 L381 202 L388 220 Z" />
              </g>
              {/* Rivière avec reflet de lune */}
              <path
                d="M0 246 C80 232 140 262 210 250 C280 238 340 268 400 252 L400 300 L0 300 Z"
                fill="#0c4a6e"
                fillOpacity="0.35"
              />
              <path
                d="M300 252 C320 248 340 254 356 250"
                fill="none"
                stroke="#fef3c7"
                strokeOpacity="0.35"
                strokeWidth="2"
                strokeLinecap="round"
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
              {/* Lanternes le long du chemin */}
              <g>
                <circle cx="150" cy="128" r="4.5" fill="url(#lantern-g)" className="animate-glow" />
                <circle cx="236" cy="112" r="4.5" fill="url(#lantern-g)" className="animate-glow" style={{ animationDelay: "0.8s" }} />
                <circle cx="286" cy="150" r="4.5" fill="url(#lantern-g)" className="animate-glow" style={{ animationDelay: "1.6s" }} />
                <circle cx="120" cy="172" r="4.5" fill="url(#lantern-g)" className="animate-glow" style={{ animationDelay: "2.2s" }} />
              </g>
              {/* Brume légère */}
              <rect x="0" y="228" width="400" height="18" fill="#cbd5e1" fillOpacity="0.05" />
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
                    <span className="absolute -right-1.5 -top-1.5 flex h-4 w-4 animate-pulse items-center justify-center rounded-full bg-amber-400 text-[10px] font-bold text-slate-950 shadow-lg shadow-amber-400/50">
                      !
                    </span>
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
                            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-400 transition-all duration-500"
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
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-500"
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
          Réclamer (+{formatNumber(rewards.exp)} exp, +{formatNumber(rewards.ryo)} ryō)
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
