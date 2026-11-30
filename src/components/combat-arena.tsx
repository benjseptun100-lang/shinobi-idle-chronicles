/**
 * Arène de combat : missions rang D à S, combat tour par tour
 * (attaque, jutsu, concentration), barres de vie et de chakra,
 * journal animé et récompenses avec bonus de première victoire.
 */

import { useState } from "react";
import type { UseGameProgress } from "../hooks/use-game-progress.ts";
import { findNinja, NINJAS } from "../lib/game.ts";
import { computeStats, type Stats } from "../lib/rpg.ts";
import { teamSynergy } from "../lib/ninja-progression.ts";
import {
  affinityLabel,
  createCombat,
  ELEMENT_INFO,
  findMission,
  MISSIONS,
  missionRewards,
  RANK_INFO,
  resolveTurn,
  type CombatAction,
  type CombatState,
  type Mission,
} from "../lib/combat.ts";
import type { MissionRewards } from "../lib/combat.ts";

function formatNumber(n: number): string {
  return n.toLocaleString("fr-FR");
}

export default function CombatArena({ game }: { game: UseGameProgress }) {
  const { save, actions } = game;
  const [combat, setCombat] = useState<CombatState | null>(null);
  const [rewards, setRewards] = useState<MissionRewards | null>(null);
  const [shake, setShake] = useState(0);

  const stats: Stats = computeStats(save.player, save.equipment.equipped);
  const lead = save.player.team.length > 0 ? findNinja(save.player.team[0]) : undefined;
  const synergy = teamSynergy(save.player.team, NINJAS);

  const startMission = (mission: Mission) => {
    setRewards(null);
    setCombat(
      createCombat({
        mission,
        playerLevel: save.player.level,
        stats,
        teamSize: save.player.team.length,
        synergy,
        lead: lead
          ? {
              name: lead.name,
              element: lead.element,
              jutsu: {
                name: lead.jutsu.name,
                multiplier: lead.jutsu.multiplier,
                chakraCost: lead.jutsu.chakraCost,
              },
            }
          : null,
      })
    );
  };

  const act = (action: CombatAction) => {
    if (!combat || combat.status !== "active") return;
    const result = resolveTurn(combat, action);
    setCombat(result.state);
    if (result.enemyDamage > 0) setShake((n) => n + 1);
    if (result.state.status === "victory") {
      setRewards(actions.completeMission(result.state.missionId));
    }
  };

  // ---------------------------------------------------------------- Écran de combat
  if (combat) {
    const mission = findMission(combat.missionId);
    const rank = RANK_INFO[mission.rank];
    const playerAffinity = affinityLabel(combat.player.element, combat.enemy.element);
    const enemyAffinity = affinityLabel(combat.enemy.element, combat.player.element);
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">
              {mission.name}{" "}
              <span
                className="ml-1 rounded px-1.5 py-0.5 text-[10px] font-bold text-slate-950"
                style={{ background: rank.color }}
              >
                {rank.label}
              </span>
            </h2>
            <p className="text-xs text-slate-400">{mission.description}</p>
          </div>
          <button
            onClick={() => {
              setCombat(null);
              setRewards(null);
            }}
            className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-700 transition-colors"
          >
            Retour aux missions
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Ennemi */}
          <section className="rounded-2xl border border-rose-900/60 bg-slate-900/60 p-4">
            <div className="flex items-center gap-3">
              <div
                className="flex h-16 w-16 items-center justify-center rounded-xl text-3xl font-bold"
                style={{
                  background: `linear-gradient(160deg, ${ELEMENT_INFO[mission.enemy.element].color}33, #0f172a)`,
                  color: ELEMENT_INFO[mission.enemy.element].color,
                }}
              >
                {mission.enemy.glyph}
              </div>
              <div className="flex-1">
                <p className="flex items-center gap-2 font-semibold">
                  {combat.enemy.name}
                  <span
                    className="rounded px-1 text-[10px]"
                    style={{ color: ELEMENT_INFO[mission.enemy.element].color }}
                  >
                    {ELEMENT_INFO[mission.enemy.element].kanji} {mission.enemy.element}
                  </span>
                  {enemyAffinity === "avantage" && (
                    <span className="text-[10px] text-rose-400">↑ fort contre vous</span>
                  )}
                  {enemyAffinity === "faiblesse" && (
                    <span className="text-[10px] text-emerald-400">↓ vulnérable</span>
                  )}
                </p>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-800 ring-1 ring-rose-900/50">
                  <div
                    className={
                      "h-full rounded-full transition-all duration-500 " +
                      (combat.enemy.hp / combat.enemy.hpMax < 0.3
                        ? "animate-glow bg-gradient-to-r from-rose-600 to-red-400"
                        : "bg-gradient-to-r from-rose-500 to-orange-400")
                    }
                    style={{ width: `${(combat.enemy.hp / combat.enemy.hpMax) * 100}%` }}
                  />
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {formatNumber(combat.enemy.hp)} / {formatNumber(combat.enemy.hpMax)} PV ·{" "}
                  ATQ {formatNumber(combat.enemy.atk)}
                </p>
              </div>
            </div>
          </section>

          {/* Joueur */}
          <section
            key={shake}
            className={
              "rounded-2xl border border-emerald-900/60 bg-slate-900/60 p-4 " +
              (shake > 0 ? "animate-shake" : "")
            }
          >
            <div className="flex items-center gap-3">
              <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-slate-800 text-3xl">
                🥷
              </div>
              <div className="flex-1">
                <p className="flex items-center gap-2 font-semibold">
                  {save.player.pseudo}
                  {combat.player.element && (
                    <span
                      className="rounded px-1 text-[10px]"
                      style={{ color: ELEMENT_INFO[combat.player.element].color }}
                    >
                      {ELEMENT_INFO[combat.player.element].kanji} {combat.player.element}
                    </span>
                  )}
                  {playerAffinity === "avantage" && (
                    <span className="text-[10px] text-emerald-400">↑ avantage élémentaire</span>
                  )}
                  {playerAffinity === "faiblesse" && (
                    <span className="text-[10px] text-rose-400">↑ faiblesse élémentaire</span>
                  )}
                </p>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-800 ring-1 ring-emerald-900/50">
                  <div
                    className={
                      "h-full rounded-full transition-all duration-500 " +
                      (combat.player.hp / combat.player.hpMax < 0.3
                        ? "animate-glow bg-gradient-to-r from-emerald-600 to-lime-400"
                        : "bg-gradient-to-r from-emerald-500 to-green-400")
                    }
                    style={{ width: `${(combat.player.hp / combat.player.hpMax) * 100}%` }}
                  />
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {formatNumber(combat.player.hp)} / {formatNumber(combat.player.hpMax)} PV ·
                  ATQ {formatNumber(combat.player.atk)}
                </p>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800 ring-1 ring-sky-900/50">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-all duration-500"
                    style={{ width: `${(combat.player.chakra / combat.player.chakraMax) * 100}%` }}
                  />
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Chakra {formatNumber(combat.player.chakra)} /{" "}
                  {formatNumber(combat.player.chakraMax)}
                  {combat.player.jutsu && ` · Jutsu : ${combat.player.jutsu.name} (${combat.player.jutsu.chakraCost})`}
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Options de combat */}
        {combat.status === "active" && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <button
              onClick={() => act("attaque")}
              className="rounded-lg bg-amber-500 px-3 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
            >
              <span aria-hidden="true">⚔️ </span>Attaque
            </button>
            <button
              onClick={() => act("jutsu")}
              disabled={!combat.player.jutsu}
              className="rounded-lg bg-violet-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <span aria-hidden="true">🌀 </span>
              Jutsu{combat.player.jutsu ? ` : ${combat.player.jutsu.name}` : " (sans meneur)"}
            </button>
            <button
              onClick={() => act("concentration")}
              className="rounded-lg bg-sky-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 transition-colors"
            >
              <span aria-hidden="true">🧘 </span>Concentration
            </button>
            <button
              onClick={() => act("soin")}
              disabled={combat.healUses <= 0}
              className="rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <span aria-hidden="true">💊 </span>Soin ({combat.healUses})
            </button>
            <button
              onClick={() => act("esquive")}
              className="rounded-lg bg-teal-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-teal-500 transition-colors"
            >
              <span aria-hidden="true">💨 </span>Esquive (60 %)
            </button>
            <button
              onClick={() => act("assaut")}
              disabled={combat.assaultUsed || combat.teamSize < 2}
              className="rounded-lg bg-rose-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title={
                combat.teamSize < 2
                  ? "Requiert au moins deux ninjas dans le groupe actif"
                  : combat.assaultUsed
                    ? "Assaut déjà utilisé ce combat"
                    : "Vos partenaires frappent avec vous"
              }
            >
              <span aria-hidden="true">👥 </span>Assaut de groupe
            </button>
          </div>
        )}

        {/* Résultat */}
        {combat.status === "victory" && rewards && (
          <div className="sheen rounded-xl border border-emerald-500/40 bg-gradient-to-r from-emerald-500/20 to-teal-500/10 p-4 animate-pop">
            <p className="font-semibold text-emerald-300">🏆 Mission accomplie !</p>
            <p className="mt-1 text-sm text-slate-300">
              <span aria-hidden="true">✨</span> +{formatNumber(rewards.exp)} exp ·{" "}
              <span aria-hidden="true">🪙</span> +{formatNumber(rewards.ryo)} ryō ·{" "}
              <span aria-hidden="true">🔷</span> +{rewards.fragments} fragments
              {rewards.firstClear && (
                <span className="ml-2 rounded bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-300">
                  PREMIÈRE VICTOIRE : récompenses doublées
                </span>
              )}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => startMission(mission)}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold hover:bg-emerald-500 transition-colors"
              >
                Recommencer
              </button>
              <button
                onClick={() => {
                  setCombat(null);
                  setRewards(null);
                }}
                className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-600 transition-colors"
              >
                Autre mission
              </button>
            </div>
          </div>
        )}
        {combat.status === "defeat" && (
          <div className="sheen rounded-xl border border-rose-500/40 bg-gradient-to-r from-rose-500/20 to-red-500/10 p-4 animate-pop">
            <p className="font-semibold text-rose-300">💥 Mission échouée…</p>
            <p className="mt-1 text-sm text-slate-300">
              Aucune récompense. Montez en niveau, améliorez votre équipe ou changez
              d'élément pour prendre l'avantage.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => startMission(mission)}
                className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
              >
                Réessayer
              </button>
              <button
                onClick={() => {
                  setCombat(null);
                  setRewards(null);
                }}
                className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-600 transition-colors"
              >
                Autre mission
              </button>
            </div>
          </div>
        )}

        {/* Journal */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
          <h4 className="text-sm font-medium text-slate-200">
            Journal du combat · tour {combat.turn}
          </h4>
          <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto pr-1 text-xs">
            {combat.log.slice(0, 6).map((line, i) => (
              <li
                key={`${combat.turn}-${i}`}
                className={i === 0 ? "text-slate-200 animate-fade-in" : "text-slate-500"}
              >
                {line}
              </li>
            ))}
          </ul>
        </section>
      </div>
    );
  }

  // ---------------------------------------------------------------- Sélection
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h2 className="text-lg font-semibold">Tour des Missions</h2>
        <p className="mt-1 text-xs text-slate-400">
          Chaque mission se joue en tours : attaquez, utilisez le jutsu de votre ninja
          de tête (consomme du chakra), concentrez-vous pour régénérer du chakra et
          lever votre garde, soignez (2 sutras par combat), esquivez (60 % de chances
          d'éviter la riposte) ou déclenchez l'assaut de groupe avec vos partenaires. Les éléments décident du combat : feu &gt; vent &gt; terre &gt;
          foudre &gt; eau &gt; feu (×1,25 d'avantage, ×0,8 en faiblesse). La première
          victoire sur une mission double ses récompenses.
        </p>
        {!lead && (
          <p className="mt-2 rounded-lg bg-slate-800/60 px-3 py-2 text-xs text-amber-300">
            Vous n'avez aucun ninja en tête d'équipe : jutsu et avantage élémentaire
            sont désactivés. Invoquez un ninja dans le Hub.
          </p>
        )}
      </section>

      <ul className="grid gap-3 sm:grid-cols-2">
        {MISSIONS.map((m) => {
          const locked = save.player.level < m.unlockLevel;
          const clearedOnce = save.missions.cleared.includes(m.id);
          const rank = RANK_INFO[m.rank];
          const preview = missionRewards(m, save.missions.cleared, game.effects.questRewardMultiplier);
          return (
            <li key={m.id} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="flex items-center gap-2 font-semibold">
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold text-slate-950"
                      style={{ background: rank.color }}
                    >
                      {rank.label}
                    </span>
                    {m.name}
                    {clearedOnce && (
                      <span className="text-[10px] font-medium text-emerald-400">✓ déjà accomplie</span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">{m.description}</p>
                </div>
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xl ring-1"
                  style={{
                    color: ELEMENT_INFO[m.enemy.element].color,
                    background: `linear-gradient(160deg, ${ELEMENT_INFO[m.enemy.element].color}2e, #0f172a)`,
                    borderColor: `${ELEMENT_INFO[m.enemy.element].color}55`,
                    boxShadow: `0 0 10px ${ELEMENT_INFO[m.enemy.element].color}33`,
                  }}
                  aria-hidden="true"
                >
                  {m.enemy.glyph}
                </span>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                {m.enemy.name} · {m.enemy.element} · récompenses :{" "}
                <span aria-hidden="true">✨</span> +{formatNumber(preview.exp)} exp,{" "}
                <span aria-hidden="true">🪙</span> +{formatNumber(preview.ryo)} ryō,{" "}
                <span aria-hidden="true">🔷</span> +{preview.fragments} fragments
                {!clearedOnce && (
                  <span className="ml-1 text-amber-400">(première victoire : ×2)</span>
                )}
              </p>
              {locked ? (
                <p className="mt-3 rounded-lg bg-slate-800/60 px-3 py-2 text-xs text-slate-400">
                  🔒 Déverrouillage au niveau {m.unlockLevel}.
                </p>
              ) : (
                <button
                  onClick={() => startMission(m)}
                  className="mt-3 w-full rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
                >
                  Partir en mission
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
