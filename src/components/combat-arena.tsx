/**
 * Arène de combat : missions rang D à S, combat tour par tour
 * (attaque, jutsu, concentration), barres de vie et de chakra,
 * journal animé et récompenses avec bonus de première victoire.
 */

import { useState } from "react";
import type { UseGameProgress } from "../hooks/use-game-progress.ts";
import { ART } from "../assets/art.ts";
import { findNinja, NINJAS } from "../lib/game.ts";
import { computeStats, type Stats } from "../lib/rpg.ts";
import { teamSynergy } from "../lib/ninja-progression.ts";
import {
  affinityLabel,
  autoResolveCombat,
  createCombat,
  ELEMENT_INFO,
  MISSIONS,
  missionRewards,
  RANK_INFO,
  resolveTurn,
  type AutoReport,
  type CombatAction,
  type CombatState,
  type Mission,
} from "../lib/combat.ts";
import type { MissionRewards } from "../lib/combat.ts";
import {
  canPrestige,
  PRESTIGE_LEVEL,
  prestigeExpBonusPct,
  prestigeStatBonusPct,
  sealsForPrestige,
} from "../lib/prestige.ts";
import {
  CRAFT_SEALS,
  CRAFT_UNLOCK_PRESTIGE,
  craftCost,
  craftStatBonusPct,
  craftedOf,
} from "../lib/seal-craft.ts";
import { STORY_BOSSES, bossAvailability, bossMission, findMissionOrBoss } from "../lib/story-bosses.ts";

function formatNumber(n: number): string {
  return n.toLocaleString("fr-FR");
}

export default function CombatArena({
  game,
  onTrialEngaged,
}: {
  game: UseGameProgress;
  /** Signale qu'une épreuve du Kage est en cours (musique d'ambiance dédiée). */
  onTrialEngaged?: (engaged: boolean) => void;
}) {
  const { save, actions } = game;
  const [combat, setCombat] = useState<CombatState | null>(null);
  const [rewards, setRewards] = useState<MissionRewards | null>(null);
  const [shake, setShake] = useState(0);
  const [confirmPrestige, setConfirmPrestige] = useState(false);
  const [autoMode, setAutoMode] = useState(false);
  const [autoReport, setAutoReport] = useState<AutoReport | null>(null);
  const [craftMessage, setCraftMessage] = useState("");

  const stats: Stats = computeStats(
    save.player,
    save.equipment.equipped,
    save.equipment.levels,
    save.prestige.seals,
    craftStatBonusPct(save.craft)
  );
  const lead = save.player.team.length > 0 ? findNinja(save.player.team[0]) : undefined;
  const synergy = teamSynergy(save.player.team, NINJAS);

  const startMission = (mission: Mission) => {
    setRewards(null);
    onTrialEngaged?.(mission.id.startsWith("t"));
    const initial = createCombat({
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
    });
    if (autoMode) {
      // Mode vitesse : le combat entier est résolu d'un coup, rapport détaillé.
      const report = autoResolveCombat(initial);
      setAutoReport(report);
      setCombat(report.state);
      if (report.state.status === "victory") {
        setRewards(actions.completeMission(report.state.missionId));
      }
    } else {
      setAutoReport(null);
      setCombat(initial);
    }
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
    const mission = findMissionOrBoss(combat.missionId);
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
              onTrialEngaged?.(false);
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
              {ART.enemies[mission.id] ? (
                <img
                  src={ART.enemies[mission.id]}
                  alt={mission.enemy.name}
                  className="h-16 w-16 rounded-xl border border-rose-900/60 object-cover"
                />
              ) : (
                <div
                  className="flex h-16 w-16 items-center justify-center rounded-xl text-3xl font-bold"
                  style={{
                    background: `linear-gradient(160deg, ${ELEMENT_INFO[mission.enemy.element].color}33, #0f172a)`,
                    color: ELEMENT_INFO[mission.enemy.element].color,
                  }}
                >
                  {mission.enemy.glyph}
                </div>
              )}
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
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-rose-500 transition-all duration-500"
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
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${(combat.player.hp / combat.player.hpMax) * 100}%` }}
                  />
                </div>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {formatNumber(combat.player.hp)} / {formatNumber(combat.player.hpMax)} PV ·
                  ATQ {formatNumber(combat.player.atk)}
                </p>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-sky-400 transition-all duration-500"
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
              Attaque
            </button>
            <button
              onClick={() => act("jutsu")}
              disabled={!combat.player.jutsu}
              className="rounded-lg bg-violet-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Jutsu{combat.player.jutsu ? ` : ${combat.player.jutsu.name}` : " (sans meneur)"}
            </button>
            <button
              onClick={() => act("concentration")}
              className="rounded-lg bg-sky-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 transition-colors"
            >
              Concentration
            </button>
            <button
              onClick={() => act("soin")}
              disabled={combat.healUses <= 0}
              className="rounded-lg bg-emerald-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Soin ({combat.healUses})
            </button>
            <button
              onClick={() => act("esquive")}
              className="rounded-lg bg-teal-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-teal-500 transition-colors"
            >
              Esquive (60 %)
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
              Assaut de groupe
            </button>
          </div>
        )}

        {/* Résultat */}
        {combat.status === "victory" && rewards && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 animate-pop">
            <div className="flex flex-col gap-3 sm:flex-row">
              <img
                src={ART.victory}
                alt="Le ninja victorieux sur la colline à l'aube, poing levé vers le ciel doré"
                className="h-28 w-full rounded-xl border border-emerald-500/40 object-cover sm:h-28 sm:w-44"
              />
              <div>
                <p className="font-semibold text-emerald-300">Mission accomplie !</p>
                <p className="mt-1 text-sm text-slate-300">
                  +{formatNumber(rewards.exp)} exp · +{formatNumber(rewards.ryo)} ryō ·{" "}
                  +{rewards.fragments} fragments
                  {rewards.firstClear && (
                    <span className="ml-2 rounded bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-300">
                      PREMIÈRE VICTOIRE : récompenses doublées
                    </span>
                  )}
                </p>
              </div>
            </div>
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
                  onTrialEngaged?.(false);
                }}
                className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-600 transition-colors"
              >
                Autre mission
              </button>
            </div>
          </div>
        )}
        {autoReport !== null && (
          <div className="mt-3 rounded-xl border border-slate-700 bg-slate-800/60 p-3 text-xs text-slate-300">
            <p className="font-semibold text-slate-200">Rapport de résolution automatique</p>
            <p className="mt-1">
              {autoReport.turns} tour(s) · {formatNumber(autoReport.playerDamage)} dégâts infligés ·
              {formatNumber(autoReport.enemyDamage)} dégâts subis · {autoReport.jutsuCount} jutsu
            </p>
            <p className="mt-1 flex flex-wrap gap-1">
              {autoReport.actions.map((a, i) => (
                <span key={i} className="rounded bg-slate-700/60 px-1.5 py-0.5 text-[10px] text-slate-400">
                  {a}
                </span>
              ))}
            </p>
          </div>
        )}

        {combat.status === "defeat" && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 animate-pop">
            <div className="flex flex-col gap-3 sm:flex-row">
              <img
                src={ART.defeat}
                alt="Le ninja épuisé à genoux sous la pluie, au crépuscule sur le champ de bataille"
                className="h-28 w-full rounded-xl border border-rose-500/40 object-cover sm:h-28 sm:w-44"
              />
              <div>
                <p className="font-semibold text-rose-300">Mission échouée…</p>
                <p className="mt-1 text-sm text-slate-300">
                  Aucune récompense. Montez en niveau, améliorez votre équipe ou changez
                  d'élément pour prendre l'avantage.
                </p>
              </div>
            </div>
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
                  onTrialEngaged?.(false);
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
          <ul className="mt-2 space-y-1 text-xs">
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
        <div className="mt-3 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setAutoMode((v) => !v)}
            className={
              "rounded-lg px-4 py-2 text-sm font-semibold transition-colors " +
              (autoMode
                ? "bg-amber-500 text-slate-950 hover:bg-amber-400"
                : "bg-slate-700 text-slate-200 hover:bg-slate-600")
            }
            aria-pressed={autoMode}
            title="Les combats sont résolus d'un coup, avec un rapport détaillé"
          >
            ⚡ Résolution automatique : {autoMode ? "activée" : "désactivée"}
          </button>
          <span className="text-xs text-slate-500">
            {autoMode
              ? "Chaque mission lancée est jouée d'un coup par la tacticienne de l'ombre."
              : "Activez pour enchaîner les missions sans jouer chaque tour."}
          </span>
        </div>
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
                  className="shrink-0 text-2xl"
                  style={{ color: ELEMENT_INFO[m.enemy.element].color }}
                  aria-hidden="true"
                >
                  {m.enemy.glyph}
                </span>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                {m.enemy.name} · {m.enemy.element} · récompenses :{" "}
                +{formatNumber(preview.exp)} exp, +{formatNumber(preview.ryo)} ryō,{" "}
                +{preview.fragments} fragments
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

      {/* Boss de chapitres */}
      <section className="rounded-2xl border border-sky-500/30 bg-slate-900/60 p-4">
        <h3 className="flex items-center gap-2 text-lg font-semibold text-sky-300">
          <span aria-hidden="true">🐉</span> Boss de chapitres
        </h3>
        <p className="mt-1 text-xs text-slate-400">
          Chaque chapitre du scénario (onglet Village) garde son gardien : terminez les trois
          quêtes d'un chapitre pour l'affronter. Un boss ne tombe qu'une seule fois, et sa
          victoire s'inscrit dans le journal de bord.
        </p>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {STORY_BOSSES.map((b) => {
            const av = bossAvailability(b, save.story, save.player.level);
            const rank = RANK_INFO[b.rank];
            return (
              <li key={b.id} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-2 font-semibold">
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-bold text-slate-950"
                        style={{ background: rank.color }}
                      >
                        {rank.label}
                      </span>
                      {b.name}
                      {av.status === "defeated" && (
                        <span className="text-[10px] font-medium text-emerald-400">✓ terrassé</span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">{b.description}</p>
                  </div>
                  <span
                    className="shrink-0 text-2xl"
                    style={{ color: ELEMENT_INFO[b.enemy.element].color }}
                    aria-hidden="true"
                  >
                    {b.enemy.glyph}
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-slate-500">
                  {b.enemy.name} · {b.enemy.element} · récompenses : +{formatNumber(b.rewards.exp)} exp,
                  {" "}+{formatNumber(b.rewards.ryo)} ryō, +{b.rewards.fragments} fragments
                </p>
                {av.status === "available" ? (
                  <button
                    onClick={() => startMission(bossMission(b))}
                    className="mt-3 w-full rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-sky-400 transition-colors"
                  >
                    Défier le boss
                  </button>
                ) : av.status === "defeated" ? (
                  <p className="mt-3 rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                    Gardien vaincu : sa garde est brisée pour toujours.
                  </p>
                ) : av.status === "locked-chapter" ? (
                  <p className="mt-3 rounded-lg bg-slate-800/60 px-3 py-2 text-xs text-slate-400">
                    🔒 Terminez les trois quêtes du chapitre (onglet Village).
                  </p>
                ) : (
                  <p className="mt-3 rounded-lg bg-slate-800/60 px-3 py-2 text-xs text-slate-400">
                    🔒 Niveau {b.unlockLevel} requis.
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Éveil du Kage (prestige) */}
      <section className="rounded-2xl border border-amber-500/30 bg-slate-900/60 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 font-semibold text-amber-300">
              <span aria-hidden="true">⛩</span> Éveil du Kage
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Sceaux accumulés : {save.prestige.seals} · éveils accomplis :{" "}
              {save.prestige.count} · bonus permanents : +
              {prestigeStatBonusPct(save.prestige.seals)} % de statistiques, +
              {prestigeExpBonusPct(save.prestige.seals)} % d'expérience.
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              S'éveiller ramène au niveau 1 : ninjas, équipement, missions accomplies
              et succès sont conservés, et chaque épreuve du Kage remportée accorde un
              sceau supplémentaire.
            </p>
          </div>
          {canPrestige(save.player, save.missions.cleared) ? (
            confirmPrestige ? (
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    game.actions.doPrestige();
                    setConfirmPrestige(false);
                    setCombat(null);
                    setRewards(null);
                    onTrialEngaged?.(false);
                  }}
                  className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
                >
                  Confirmer l'éveil (+{sealsForPrestige(save.missions.cleared)} sceaux)
                </button>
                <button
                  onClick={() => setConfirmPrestige(false)}
                  className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-600 transition-colors"
                >
                  Annuler
                </button>
              </div>
            ) : (
              <button
                onClick={() => setConfirmPrestige(true)}
                className="shrink-0 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
              >
                S'éveiller (+{sealsForPrestige(save.missions.cleared)} sceaux)
              </button>
            )
          ) : (
            <p className="shrink-0 rounded-lg bg-slate-800/60 px-3 py-2 text-xs text-slate-400">
              Atteignez le niveau {PRESTIGE_LEVEL} et triomphez de l'épreuve du Kage III
              pour vous éveiller.
            </p>
          )}
        </div>
      </section>

      {/* Atelier de sceaux (prestige secondaire) */}
      <section className="rounded-2xl border border-sky-500/30 bg-slate-900/60 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="flex items-center gap-2 font-semibold text-sky-300">
              <span aria-hidden="true">🪷</span> Atelier de sceaux
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Après un premier Éveil du Kage, gravez des sceaux mineurs permanents : jusqu'à
              10 par voie, au coût croissant. Bonus actuels : +
              {craftStatBonusPct(save.craft)} % de statistiques.
            </p>
          </div>
          {save.prestige.count < CRAFT_UNLOCK_PRESTIGE && (
            <p className="shrink-0 rounded-lg bg-slate-800/60 px-3 py-2 text-xs text-slate-400">
              Atelier scellé : accomplissez un premier Éveil du Kage pour l'ouvrir.
            </p>
          )}
        </div>
        {save.prestige.count >= CRAFT_UNLOCK_PRESTIGE && (
          <>
            <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-4">
              {CRAFT_SEALS.map((seal) => {
                const crafted = craftedOf(save.craft, seal.id);
                const cost = craftCost(seal, crafted);
                const affordable =
                  crafted < seal.max && save.player.ryo >= cost.ryo && save.player.fragments >= cost.fragments;
                return (
                  <div key={seal.id} className="rounded-xl bg-slate-800/50 p-3 ring-1 ring-slate-700/60">
                    <p className="text-sm font-semibold">
                      <span className="mr-1.5" aria-hidden="true">{seal.icon}</span>
                      {seal.name}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">{seal.description}</p>
                    <p className="mt-1.5 text-xs font-medium text-sky-300">{seal.effect}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Gravés : {crafted}/{seal.max}
                    </p>
                    <button
                      onClick={() => {
                        const result = actions.craftSeal(seal.id);
                        setCraftMessage(result.message);
                      }}
                      disabled={crafted >= seal.max || !affordable}
                      className={
                        "mt-2 w-full rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors " +
                        (crafted >= seal.max
                          ? "bg-slate-800 text-slate-500 cursor-not-allowed"
                          : affordable
                            ? "bg-sky-500 text-slate-950 hover:bg-sky-400"
                            : "bg-slate-800 text-slate-500 cursor-not-allowed")
                      }
                    >
                      {crafted >= seal.max
                        ? "Voie achevée"
                        : formatNumber(cost.ryo) + " ryō + " + cost.fragments + " frag."}
                    </button>
                  </div>
                );
              })}
            </div>
            {craftMessage !== "" && (
              <p className="mt-3 rounded-lg bg-slate-800/60 px-3 py-2 text-xs text-slate-200" role="status">
                {craftMessage}
              </p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
