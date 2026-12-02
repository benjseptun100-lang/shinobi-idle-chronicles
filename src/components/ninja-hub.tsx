/**
 * Hub Ninja : espace joueur, personnalisation du profil, invocations,
 * mini-jeux (Réflexe, Sceau du parchemin) et guildes.
 */

import { useState } from "react";
import type { UseGameProgress } from "../hooks/use-game-progress.ts";
import {
  GACHA,
  NINJAS,
  featuredSSR,
  findNinja,
  multiPullCost,
  type Ninja,
  type PullOutcome,
} from "../lib/game.ts";
import { EQUIPMENT, findTitle } from "../lib/rpg.ts";
import { isVipActive } from "../lib/payments.ts";
import MiniGames from "./mini-games.tsx";
import NinjaPortrait from "./ninja-portrait.tsx";
import {
  MAX_AWAKENINGS,
  MAX_NINJA_LEVEL,
  affinityRankFor,
  awakeningCost,
  awakeningsOf,
  canAwaken,
  canEvolve,
  effectiveNinja,
  evolutionCost,
  expForNinjaLevel,
  gradeOf,
  TALENTS,
  TRAINING_NINJA_EXP_PER_SESSION,
  dojoTrainingCost,
  nextAffinityRank,
  ninjaExpOf,
  ninjaLevelOf,
  talentBonusOf,
  talentsOf,
  statBreakdown,
  teamSynergy,
  type EvolutionEvent,
} from "../lib/ninja-progression.ts";
import {
  bossDamagePerVictory,
  guildBossFor,
  rollGuildBoss,
} from "../lib/guild-boss.ts";
import {
  guildBonus,
  guildTotalContribution,
  leaderboard,
  SAMPLE_GUILDS,
  type GuildMembership,
} from "../lib/guilds.ts";
import { ACHIEVEMENTS } from "../lib/achievements.ts";
import { CODEX_MILESTONES, codexStatus, type CodexContext } from "../lib/codex.ts";
import {
  SEASON_LEVELS,
  SEASON_TRACK,
  seasonEndsAt,
  seasonKeyOf,
  seasonProgressOf,
  seasonXp,
} from "../lib/season.ts";
import {
  guildQuestFor,
  guildQuestProgress,
  rollGuildQuest,
} from "../lib/guild-quest.ts";

function formatNumber(n: number): string {
  return n.toLocaleString("fr-FR");
}

const AVATARS = ["🥷", "🦊", "🐉", "🌙", "⚔️", "🍥"];
const STARS = ["★", "★", "★", "★", "★"];

function TeamSection({
  game,
  synergy,
}: {
  game: UseGameProgress;
  synergy: { distinctElements: number; atkMultiplier: number; hpMultiplier: number };
}) {
  const { save, actions } = game;
  const team = save.player.team;
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-semibold">Groupe actif</h3>
        <span className="text-xs text-emerald-400">
          Synergie : +{Math.round((synergy.atkMultiplier - 1) * 100)} % ATQ ·{" "}
          +{Math.round((synergy.hpMultiplier - 1) * 100)} % PV ·{" "}
          {synergy.distinctElements} élément(s) distinct(s)
        </span>
      </div>
      <p className="mt-1 text-xs text-slate-400">
        Jusqu'à trois ninjas. Le premier est le meneur : son élément et son jutsu
        sont utilisés en mission, et il gagne l'affinité. Un groupe aux éléments
        variés reçoit une synergie d'attaque supérieure.
      </p>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {[0, 1, 2].map((slot) => {
          const id = team[slot];
          const n = id ? findNinja(id) : null;
          return (
            <div
              key={slot}
              className={
                "flex items-center gap-3 rounded-xl p-3 " +
                (n ? "bg-slate-800/60" : "border border-dashed border-slate-700")
              }
            >
              {n ? (
                <>
                  <NinjaPortrait
                    ninja={n}
                    className="h-16 w-13 shrink-0"
                    frameClassName={n.rarity === "SSR" ? "ring-amber-400" : "ring-sky-400"}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {n.name}
                      {slot === 0 && (
                        <span className="ml-1.5 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                          MENEUR
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {n.element} ·{" "}
                      <span className="text-amber-300">
                        {STARS.slice(0, gradeOf(save.player, n.id)).join("")}
                      </span>
                      {awakeningsOf(save.player, n.id) > 0 && (
                        <span
                          className="ml-1 text-fuchsia-300"
                          title={`Éveil ${awakeningsOf(save.player, n.id)}/${MAX_AWAKENINGS}`}
                        >
                          {"◆".repeat(awakeningsOf(save.player, n.id))}
                        </span>
                      )}
                      <span className="ml-1 text-[10px] font-semibold text-sky-300">
                        Nv {ninjaLevelOf(save.player, n.id)}
                      </span>
                    </p>
                    {slot !== 0 && (
                      <button
                        onClick={() =>
                          actions.setTeamOrder([n.id, ...team.filter((t) => t !== n.id)])
                        }
                        className="mt-1 rounded bg-sky-600 px-2 py-0.5 text-[10px] font-medium hover:bg-sky-500 transition-colors"
                      >
                        Mettre en tête
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <p className="w-full text-center text-xs text-slate-500">
                  Emplacement libre
                </p>
              )}
            </div>
          );
        })}
      </div>
      {team.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {[1, 5].map((n) => (
            <button
              key={n}
              onClick={() => {
                if (!actions.trainTeam(n)) {
                  window.alert(
                    `Entraînement impossible : ${formatNumber(dojoTrainingCost(n))} ryō requis.`
                  );
                }
              }}
              className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 transition-colors"
              title="Exp de ninja offerte à chaque membre du groupe"
            >
              🏋️ S'entraîner ×{n} ({formatNumber(dojoTrainingCost(n))} ryō · +{n * TRAINING_NINJA_EXP_PER_SESSION} exp/ninja)
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export default function NinjaHub({ game }: { game: UseGameProgress }) {
  const { save, actions, lastPull, lastMultiPull, lastEvolution } = game;
  const [pseudoDraft, setPseudoDraft] = useState(save.player.pseudo);
  const [expandedTalents, setExpandedTalents] = useState<string | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const avatar = save.profile.avatar;
  const vip = isVipActive(save.vip);
  const title = save.profile.titleId ? findTitle(save.profile.titleId) : null;
  const synergy = teamSynergy(save.player.team, NINJAS);
  const featured = featuredSSR();

  return (
    <div className="space-y-4">
      {/* Profil */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex flex-wrap items-center gap-4">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-800 text-2xl"
            style={{ boxShadow: `0 0 0 2px ${save.profile.color}, 0 0 16px ${save.profile.color}55` }}
          >
            {avatar}
          </div>
          <div className="flex-1 min-w-48">
            <div className="flex items-center gap-2">
              <input
                value={pseudoDraft}
                onChange={(e) => setPseudoDraft(e.target.value)}
                onBlur={() => actions.setPseudo(pseudoDraft)}
                maxLength={24}
                className="w-48 rounded-lg bg-slate-800 px-3 py-1.5 text-sm outline-none ring-amber-500/50 focus:ring-2"
                aria-label="Pseudo"
              />
              {vip && (
                <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400 ring-1 ring-emerald-500/40">
                  BADGE VIP
                </span>
              )}
              {title && (
                <span
                  className="rounded px-2 py-0.5 text-[10px] font-semibold text-slate-950"
                  style={{ background: save.profile.color }}
                >
                  {title.label}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Niveau {save.player.level} · {formatNumber(save.player.ryo)} ryō ·{" "}
              {save.player.fragments} fragments
            </p>
          </div>
          <div className="flex gap-1.5">
            {AVATARS.map((a) => (
              <button
                key={a}
                onClick={() => actions.setProfile({ avatar: a })}
                className={
                  "h-9 w-9 rounded-lg text-lg transition-transform hover:scale-110 " +
                  (avatar === a ? "bg-amber-500/20 ring-1 ring-amber-400" : "bg-slate-800")
                }
              >
                {a}
              </button>
            ))}
          </div>
        </div>
      </section>

      <TeamSection game={game} synergy={synergy} />

      {lastEvolution && (
        <EvolutionBanner
          event={lastEvolution}
          key={`${lastEvolution.ninjaId}-${lastEvolution.kind}-${lastEvolution.grade}-${lastEvolution.awakenings}`}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Invocations */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
          <h3 className="text-lg font-semibold">Invocations</h3>
          <p className="mt-1 text-xs text-slate-400">
            {formatNumber(GACHA.COST)} ryō par invocation · SSR garanti au bout de{" "}
            {GACHA.PITY_LIMIT} tirages ({save.player.pity}/{GACHA.PITY_LIMIT}).
          </p>

          <div className="mt-3 flex items-center gap-3 rounded-xl border border-fuchsia-500/30 bg-gradient-to-r from-fuchsia-500/15 to-slate-900/60 p-3">
            <NinjaPortrait
              ninja={featured}
              className="h-16 w-13 shrink-0"
              frameClassName="ring-fuchsia-400"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-wide text-fuchsia-300">
                Bannière à taux up · SSR en vedette
              </p>
              <p className="truncate text-sm font-semibold">
                {featured.name} <span className="text-xs font-normal text-slate-400">({featured.title})</span>
              </p>
              <p className="text-[11px] text-slate-400">
                {Math.round(GACHA.BANNER_SSR_RATE * 100)} % de SSR · la pitié {GACHA.PITY_LIMIT} garantit {featured.name} · doublons = fragments
              </p>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              onClick={() => {
                if (!actions.pullBanner()) {
                  window.alert(`Il vous faut ${formatNumber(GACHA.COST)} ryō pour invoquer sur la bannière.`);
                }
              }}
              className="rounded-lg bg-fuchsia-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-fuchsia-500 transition-colors"
            >
              Bannière ({formatNumber(GACHA.COST)} ryō)
            </button>
            <button
              onClick={() => {
                if (!actions.pullMultiBanner()) {
                  window.alert(
                    `Il vous faut ${formatNumber(multiPullCost())} ryō pour la bannière x${GACHA.MULTI_PULL_SIZE}.`
                  );
                }
              }}
              className="rounded-lg bg-fuchsia-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-fuchsia-600 transition-colors"
            >
              Bannière x{GACHA.MULTI_PULL_SIZE} ({formatNumber(multiPullCost())} ryō)
            </button>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              onClick={() => {
                if (!actions.pull()) {
                  window.alert(`Il vous faut ${formatNumber(GACHA.COST)} ryō pour invoquer.`);
                }
              }}
              className="rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
            >
              Invoquer ({formatNumber(GACHA.COST)} ryō)
            </button>
            <button
              onClick={() => {
                if (!actions.pullMulti()) {
                  window.alert(
                    `Il vous faut ${formatNumber(multiPullCost())} ryō pour l'invocation x${GACHA.MULTI_PULL_SIZE}.`
                  );
                }
              }}
              className="rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 transition-colors"
            >
              Invocation x{GACHA.MULTI_PULL_SIZE} ({formatNumber(multiPullCost())} ryō)
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            L'invocation x{GACHA.MULTI_PULL_SIZE} coûte 10 % moins cher et garantit au moins un ninja SR.
          </p>

          {lastPull && (
            <PullBanner outcome={lastPull.outcome} key={Date.now()} />
          )}
          {lastMultiPull && <MultiPullBanner game={game} key={`multi-${Date.now()}`} />}

          <h4 className="mt-5 text-sm font-medium text-slate-200">Collection ({save.player.ninjas.length})</h4>
          <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {save.player.ninjas.map((id) => {
              const n = findNinja(id);
              if (!n) return null;
              const grade = gradeOf(save.player, id);
              const awakenings = awakeningsOf(save.player, id);
              const level = ninjaLevelOf(save.player, id);
              const nExp = ninjaExpOf(save.player, id);
              const eff = effectiveNinja(
                n,
                grade,
                save.player.ninjaAffinity[id] ?? 0,
                awakenings,
                level,
                talentBonusOf(save.player, id)
              );
              const bd = statBreakdown(
                n,
                grade,
                save.player.ninjaAffinity[id] ?? 0,
                awakenings,
                level,
                talentBonusOf(save.player, id)
              );
              const rank = affinityRankFor(save.player.ninjaAffinity[id] ?? 0);
              const nextRank = nextAffinityRank(save.player.ninjaAffinity[id] ?? 0);
              const cost = canEvolve(grade) ? evolutionCost(grade) : null;
              const awakening = !cost && canAwaken(awakenings) ? awakeningCost(awakenings) : null;
              return (
                <li
                  key={id}
                  className={
                    "flex gap-3 rounded-lg p-2.5 text-xs ring-1 " +
                    (n.rarity === "SSR"
                      ? "bg-amber-500/10 ring-amber-500/40"
                      : "bg-sky-500/10 ring-sky-500/40")
                  }
                >
                  <NinjaPortrait
                    ninja={n}
                    className="h-20 w-16 shrink-0"
                    frameClassName={n.rarity === "SSR" ? "ring-amber-400" : "ring-sky-400"}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {n.name}{" "}
                      <span className="text-amber-300" title={`Grade ${grade}`}>
                        {STARS.slice(0, grade).join("")}
                      </span>
                      {awakenings > 0 && (
                        <span
                          className="ml-1 text-fuchsia-300"
                          title={`Éveil ${awakenings}/${MAX_AWAKENINGS}`}
                        >
                          {"◆".repeat(awakenings)}
                        </span>
                      )}
                      <span className="ml-1 rounded bg-sky-500/20 px-1 text-[10px] font-semibold text-sky-300">
                        Nv {level}
                      </span>
                    </p>
                    <p className="mt-0.5 text-slate-400">
                      {n.rarity} · {n.element} · ATQ {eff.atk} · PV {eff.hp} · {n.jutsu.name}
                    </p>
                    {level < MAX_NINJA_LEVEL && (
                      <div
                        className="mt-1 h-1 overflow-hidden rounded-full bg-slate-800"
                        title={`Exp de ${n.name} : ${nExp}/${expForNinjaLevel(level)}`}
                      >
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-all duration-500"
                          style={{ width: `${Math.min(100, (nExp / expForNinjaLevel(level)) * 100)}%` }}
                        />
                      </div>
                    )}
                    <p className="mt-0.5 text-[11px]" style={{ color: rank.color }}>
                      Affinité {rank.id}
                      {nextRank && <span className="text-slate-500"> · {save.player.ninjaAffinity[id] ?? 0}/{nextRank.min} pts</span>}
                    </p>
                    {detailsId === id && (
                      <div className="mt-1.5 rounded-lg bg-slate-800/70 p-2 text-[11px]">
                        <p className="font-semibold text-slate-300">
                          Base : ATQ {bd.base.atk} · PV {bd.base.hp} · Chakra {bd.base.chakraMax}
                        </p>
                        <ul className="mt-1 space-y-0.5">
                          {bd.sources.map((s) => (
                            <li key={s.label} className="flex items-baseline justify-between gap-2 text-slate-400">
                              <span>{s.label}</span>
                              <span className="whitespace-nowrap text-slate-300">
                                {s.mult !== 1 && `×${s.mult.toFixed(2)} `}
                                {s.dmgBonus > 0 && `dégâts +${Math.round(s.dmgBonus * 100)} % `}
                                {s.atkBonus > 0 && `ATQ +${Math.round(s.atkBonus * 100)} % `}
                                {s.hpBonus > 0 && `PV +${Math.round(s.hpBonus * 100)} % `}
                                {s.chakraBonus > 0 && `chakra +${Math.round(s.chakraBonus * 100)} %`}
                              </span>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-1 font-semibold text-slate-200">
                          Total : ATQ {bd.total.atk} · PV {bd.total.hp} · Chakra {bd.total.chakraMax} · dégâts ×{bd.total.damageMultiplier.toFixed(2)}
                        </p>
                      </div>
                    )}
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <button
                        onClick={() => setDetailsId(detailsId === id ? null : id)}
                        className="rounded bg-slate-700 px-2 py-0.5 text-[10px] font-medium hover:bg-slate-600 transition-colors"
                      >
                        {detailsId === id ? "Masquer" : "Détails"}
                      </button>
                      {save.player.team.includes(id) ? (
                        <>
                          <button
                            onClick={() => actions.setTeamOrder(save.player.team.filter((t) => t !== id))}
                            className="rounded bg-slate-700 px-2 py-0.5 text-[10px] font-medium hover:bg-slate-600 transition-colors"
                          >
                            Retirer du groupe
                          </button>
                          {save.player.team[0] !== id && (
                            <button
                              onClick={() => actions.setTeamOrder([id, ...save.player.team.filter((t) => t !== id)])}
                              className="rounded bg-sky-600 px-2 py-0.5 text-[10px] font-medium hover:bg-sky-500 transition-colors"
                            >
                              Mettre en tête
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          onClick={() => actions.setTeamOrder([...save.player.team, id])}
                          disabled={save.player.team.length >= 3}
                          className="rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-medium hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                        >
                          Ajouter au groupe
                        </button>
                      )}
                      {cost ? (
                        <button
                          onClick={() => {
                            if (!actions.evolveNinjaById(id)) {
                              window.alert(
                                `Évolution impossible : ${cost.fragments} fragments et ${cost.ryo} ryō requis.`
                              );
                            }
                          }}
                          className="rounded bg-amber-500 px-2 py-0.5 text-[10px] font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
                        >
                          Évoluer ({cost.fragments} frag., {cost.ryo} ryō)
                        </button>
                      ) : awakening ? (
                        <button
                          onClick={() => {
                            if (!actions.awakenNinjaById(id)) {
                              window.alert(
                                `Éveil impossible : ${awakening.fragments} fragments et ${awakening.ryo} ryō requis.`
                              );
                            }
                          }}
                          className="rounded bg-fuchsia-500 px-2 py-0.5 text-[10px] font-semibold text-slate-950 hover:bg-fuchsia-400 transition-colors"
                        >
                          Éveiller ({awakening.fragments} frag., {awakening.ryo} ryō)
                        </button>
                      ) : (
                        <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-500">
                          Éveil maximum
                        </span>
                      )}
                      <button
                        onClick={() => setExpandedTalents(expandedTalents === id ? null : id)}
                        className="rounded bg-violet-600/80 px-2 py-0.5 text-[10px] font-medium hover:bg-violet-500 transition-colors"
                      >
                        🔮 Talents ({talentsOf(save.player, id).length}/{TALENTS.length})
                      </button>
                    </div>
                    {expandedTalents === id && (
                      <ul className="mt-2 space-y-1 rounded-lg bg-slate-800/60 p-2">
                        {TALENTS.map((t) => {
                          const unlocked = talentsOf(save.player, id).includes(t.id);
                          return (
                            <li key={t.id} className="flex items-center justify-between gap-2 text-[11px]">
                              <span>
                                <span className="mr-1" aria-hidden="true">{t.icon}</span>
                                {t.label} <span className="text-slate-500">· {t.description}</span>
                              </span>
                              {unlocked ? (
                                <span className="text-emerald-400">✓</span>
                              ) : (
                                <button
                                  onClick={() => {
                                    if (!actions.unlockTalent(id, t.id)) {
                                      window.alert(`Talent impossible : ${t.cost} fragments requis.`);
                                    }
                                  }}
                                  disabled={save.player.fragments < t.cost}
                                  className="rounded bg-violet-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                >
                                  {t.cost} frag.
                                </button>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </li>
              );
            })}
            {save.player.ninjas.length === 0 && (
              <li className="text-xs text-slate-500">Aucun ninja : invoquez votre premier compagnon.</li>
            )}
          </ul>
        </section>

        <MiniGames game={game} />
      </div>

      <GuildsSection game={game} />

      <AchievementsSection game={game} />

      <CodexSection game={game} />

      <SeasonSection game={game} />
    </div>
  );
}

function EvolutionBanner({ event }: { event: EvolutionEvent }) {
  const n = findNinja(event.ninjaId);
  if (!n) return null;
  return (
    <div className="flex items-center gap-3 rounded-lg bg-fuchsia-500/15 px-3 py-2 text-sm text-fuchsia-200 ring-1 ring-fuchsia-500/40 animate-pop">
      <NinjaPortrait
        ninja={n}
        className="h-12 w-10 shrink-0"
        frameClassName={n.rarity === "SSR" ? "ring-amber-400" : "ring-sky-400"}
      />
      <p>
        {event.kind === "evolution" ? (
          <>
            ✨ <span className="font-semibold">{n.name}</span> passe au grade {event.grade}★
          </>
        ) : (
          <>
            🌟 <span className="font-semibold">{n.name}</span> s&apos;éveille ({event.awakenings}/
            {MAX_AWAKENINGS})
          </>
        )}{" "}
        <span className="text-xs text-fuchsia-300/80">+{event.affinityGained} affinité</span>
      </p>
    </div>
  );
}

function PullBanner({ outcome }: { outcome: PullOutcome }) {
  if (outcome.kind === "fragment") {
    return (
      <p className="mt-3 rounded-lg bg-slate-800 px-3 py-2 text-sm text-slate-300 animate-fade-in">
        Aucun ninja… mais +{outcome.amount} fragments d'invocation.
      </p>
    );
  }
  const n: Ninja = outcome.ninja;
  return (
    <div
      className={
        "mt-3 flex items-center gap-3 rounded-lg px-3 py-2 text-sm animate-fade-in " +
        (n.rarity === "SSR" ? "bg-amber-500/15 text-amber-200" : "bg-sky-500/15 text-sky-200")
      }
    >
      <NinjaPortrait
        ninja={n}
        className="h-16 w-13 shrink-0"
        frameClassName={n.rarity === "SSR" ? "ring-amber-400" : "ring-sky-400"}
      />
      <p>
        {outcome.isNew ? "Nouveau ninja" : "Doublon"} :{" "}
        <span className="font-semibold">{n.name}</span>, {n.title} ({n.rarity}).
      </p>
    </div>
  );
}

function MultiPullBanner({ game }: { game: UseGameProgress }) {
  const outcomes = game.lastMultiPull?.outcomes ?? [];
  const ninjas = outcomes.filter((o): o is Extract<PullOutcome, { kind: "ninja" }> => o.kind === "ninja");
  const fragments = outcomes.reduce(
    (acc, o) => (o.kind === "fragment" ? acc + o.amount : acc),
    0
  );
  if (outcomes.length === 0) return null;
  return (
    <div className="mt-3 rounded-lg bg-slate-800/70 p-3 animate-fade-in">
      <p className="text-sm font-medium">
        Invocation x{GACHA.MULTI_PULL_SIZE} :{" "}
        <span className="text-amber-300">{ninjas.length} ninja(s)</span>
        {fragments > 0 && <span className="text-slate-400"> · +{fragments} fragments</span>}
      </p>
      {ninjas.length > 0 && (
        <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ninjas.map((o, i) => (
            <li
              key={`${o.ninja.id}-${i}`}
              className={
                "rounded-md p-2 text-[11px] ring-1 " +
                (o.ninja.rarity === "SSR"
                  ? "bg-amber-500/10 text-amber-200 ring-amber-500/40"
                  : "bg-sky-500/10 text-sky-200 ring-sky-500/40")
              }
            >
              <span className="font-semibold">{o.ninja.name}</span>
              <span className="ml-1 opacity-70">{o.ninja.rarity}</span>
              {o.isNew && <span className="ml-1 text-emerald-400">NOUVEAU</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// --- Mini-jeu : Réflexe ------------------------------------------------------

function GuildQuestPanel({
  game,
  membership,
}: {
  game: UseGameProgress;
  membership: GuildMembership;
}) {
  const { save, actions } = game;
  const now = Date.now();
  const state = rollGuildQuest(save.guildQuest, membership, now);
  const quest = guildQuestFor(now);
  const prog = guildQuestProgress(quest, state, membership);
  const done = prog >= quest.amount;
  const claimed = state.claimed;
  return (
    <div className="mt-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-medium">🗓️ Quête de guilde · {quest.label}</p>
        <span className="text-[11px] text-slate-500">{state.weekKey}</span>
      </div>
      <p className="mt-0.5 text-xs text-slate-400">{quest.description}</p>
      <div className="mt-1.5 flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-700">
          <div
            className={
              "h-full rounded-full transition-all duration-500 " +
              (done ? "bg-gradient-to-r from-emerald-400 to-teal-300" : "bg-slate-500")
            }
            style={{ width: `${Math.min(100, (prog / quest.amount) * 100)}%` }}
          />
        </div>
        <span className="text-[11px] text-slate-500">
          {prog}/{quest.amount}
        </span>
      </div>
      {done && !claimed && (
        <button
          onClick={() => {
            const r = actions.claimGuildQuest();
            if (r) {
              window.alert(
                `Quête de guilde « ${quest.label} » : +${r.exp} exp, +${r.ryo} ryō, +${r.fragments} fragments, +${r.contribution} contribution.`
              );
            }
          }}
          className="mt-2 w-full rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
        >
          Réclamer (+{quest.rewards.exp} exp, +{quest.rewards.ryo} ryō, +{quest.rewards.fragments} frag., +{quest.rewards.contribution} contrib.)
        </button>
      )}
      {claimed && (
        <p className="mt-2 text-xs text-emerald-400">✓ Récompense de la semaine réclamée</p>
      )}
    </div>
  );
}

function GuildBossPanel({
  game,
  membership,
}: {
  game: UseGameProgress;
  membership: GuildMembership;
}) {
  const { save, actions } = game;
  const now = Date.now();
  const state = rollGuildBoss(save.guildBoss, now);
  const boss = guildBossFor(now);
  const pct = Math.max(0, Math.min(100, (state.hp / boss.hpMax) * 100));
  return (
    <div className="mt-3 rounded-xl border border-rose-500/25 bg-rose-500/5 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm font-medium">
          <span className="mr-1" aria-hidden="true">{boss.icon}</span>Boss de guilde · {boss.name}
        </p>
        <span className="text-[11px] text-slate-500">{state.weekKey}</span>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-700">
          <div
            className={
              "h-full rounded-full transition-all duration-500 " +
              (state.defeated
                ? "bg-gradient-to-r from-emerald-400 to-teal-300"
                : "bg-gradient-to-r from-rose-500 to-red-400")
            }
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="whitespace-nowrap text-[11px] text-slate-500">
          {formatNumber(state.hp)}/{formatNumber(boss.hpMax)} PV
        </span>
      </div>
      <p className="mt-1 text-[11px] text-slate-400">
        Chaque victoire de mission inflige {formatNumber(bossDamagePerVictory(save.player))} dégâts au boss.
      </p>
      {state.defeated && !state.claimed && (
        <button
          onClick={() => {
            const r = actions.claimGuildBoss();
            if (r) {
              window.alert(
                `Boss « ${boss.name} » vaincu : +${r.exp} exp, +${r.ryo} ryō, +${r.fragments} fragments, +${r.contribution} contribution.`
              );
            }
          }}
          className="mt-2 w-full rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 transition-colors"
        >
          Réclamer (+{boss.rewards.exp} exp, +{boss.rewards.ryo} ryō, +{boss.rewards.fragments} frag., +{boss.rewards.contribution} contrib.)
        </button>
      )}
      {state.claimed && (
        <p className="mt-2 text-xs text-emerald-400">✓ Boss de la semaine vaincu et récompensé</p>
      )}
    </div>
  );
}

function AchievementsSection({ game }: { game: UseGameProgress }) {
  const { save, actions } = game;
  const unlocked = save.achievements.unlocked;
  const claimed = save.achievements.claimed;
  const unclaimed = unlocked.filter((id) => !claimed.includes(id));
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-baseline justify-between">
        <h3 className="text-lg font-semibold">🏆 Succès</h3>
        <span className="text-xs text-slate-400">
          {unlocked.length}/{ACHIEVEMENTS.length} débloqués
          {unclaimed.length > 0 && (
            <span className="ml-2 text-amber-300">· {unclaimed.length} à réclamer</span>
          )}
        </span>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {ACHIEVEMENTS.map((a) => {
          const isUnlocked = unlocked.includes(a.id);
          const isClaimed = claimed.includes(a.id);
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
                  onClick={() => {
                    const r = actions.claimAchievementById(a.id);
                    if (r) {
                      window.alert(
                        `Succès « ${a.label} » : +${r.exp} exp, +${r.ryo} ryō` +
                          (r.fragments > 0 ? `, +${r.fragments} fragments` : "") +
                          "."
                      );
                    }
                  }}
                  className="mt-2 w-full rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
                >
                  Réclamer (+{a.rewards.exp} exp
                  {a.rewards.ryo > 0 ? `, +${a.rewards.ryo} ryō` : ""}
                  {a.rewards.fragments > 0 ? `, +${a.rewards.fragments} frag.` : ""})
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function CodexSection({ game }: { game: UseGameProgress }) {
  const { save, actions } = game;
  const ctx: CodexContext = {
    ownedIds: save.player.ninjas,
    grades: Object.fromEntries(save.player.ninjas.map((n) => [n, gradeOf(save.player, n)])),
  };
  const status = codexStatus(ctx, save.codex);
  const claimedCount = status.filter((x) => x.claimed).length;
  const claimable = status.filter((x) => x.met && !x.claimed).length;
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-baseline justify-between">
        <h3 className="text-lg font-semibold">📖 Codex</h3>
        <span className="text-xs text-slate-400">
          {claimedCount}/{CODEX_MILESTONES.length} paliers réclamés
          {claimable > 0 && (
            <span className="ml-2 text-amber-300">· {claimable} à réclamer</span>
          )}
        </span>
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {status.map((s) => (
          <li
            key={s.milestone.id}
            className={
              "rounded-xl p-3 ring-1 " +
              (s.met
                ? "bg-indigo-500/10 ring-indigo-500/30"
                : "bg-slate-800/50 opacity-70 ring-slate-700/50")
            }
          >
            <p className="text-sm font-medium">
              <span className="mr-1.5" aria-hidden="true">{s.milestone.icon}</span>
              {s.milestone.label}
              {s.claimed && (
                <span className="ml-2 text-[10px] text-emerald-400">✓ réclamé</span>
              )}
            </p>
            <p className="mt-0.5 text-xs text-slate-400">{s.milestone.description}</p>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-700">
                <div
                  className={
                    "h-full rounded-full transition-all duration-500 " +
                    (s.met ? "bg-gradient-to-r from-indigo-400 to-violet-400" : "bg-slate-500")
                  }
                  style={{ width: `${Math.min(100, (s.current / s.target) * 100)}%` }}
                />
              </div>
              <span className="whitespace-nowrap text-[11px] text-slate-500">
                {s.current}/{s.target}
              </span>
            </div>
            {s.met && !s.claimed && (
              <button
                onClick={() => {
                  const r = actions.claimCodexById(s.milestone.id);
                  if (r) {
                    window.alert(
                      `Codex « ${s.milestone.label} » : +${r.exp} exp, +${r.ryo} ryō` +
                        (r.fragments > 0 ? `, +${r.fragments} fragments` : "") +
                        "."
                    );
                  }
                }}
                className="mt-2 w-full rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400 transition-colors"
              >
                Réclamer (+{s.milestone.rewards.exp} exp
                {s.milestone.rewards.ryo > 0 ? `, +${s.milestone.rewards.ryo} ryō` : ""}
                {s.milestone.rewards.fragments > 0
                  ? `, +${s.milestone.rewards.fragments} frag.`
                  : ""}
                )
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SeasonSection({ game }: { game: UseGameProgress }) {
  const { save, actions } = game;
  const now = Date.now();
  const key = seasonKeyOf(now);
  const xp = seasonXp(save.season, save.quests.counters.exp_cumule);
  const prog = seasonProgressOf(xp);
  const daysLeft = Math.max(1, Math.ceil((seasonEndsAt(now) - now) / 86_400_000));
  const claimedCount = save.season.claimed.length;
  const pct =
    prog.level >= SEASON_LEVELS ? 100 : Math.min(100, (prog.current / (prog.needed || 1)) * 100);
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-baseline justify-between">
        <h3 className="text-lg font-semibold">🎫 Passe de saison {key}</h3>
        <span className="text-xs text-slate-400">
          Niveau {prog.level}/{SEASON_LEVELS} · {claimedCount} réclamé(s) · {daysLeft} j restants
        </span>
      </div>
      <div className="mt-2">
        <div className="flex justify-between text-[11px] text-slate-400">
          <span>XP de saison : {formatNumber(xp)}</span>
          <span>
            {formatNumber(prog.current)}/{formatNumber(prog.needed || 1)}
          </span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-700">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-sky-500 transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
      <div className="mt-3 grid grid-cols-10 gap-1">
        {SEASON_TRACK.map((r, i) => {
          const level = i + 1;
          const reached = level <= prog.level;
          const claimed = save.season.claimed.includes(level);
          return (
            <button
              key={level}
              disabled={!reached || claimed}
              title={`Niv. ${level} : +${r.exp} exp, +${r.ryo} ryō${r.fragments > 0 ? `, +${r.fragments} frag.` : ""}`}
              onClick={() => {
                const res = actions.claimSeasonLevelById(level);
                if (res) {
                  window.alert(
                    `Passe de saison niv. ${level} : +${res.exp} exp, +${res.ryo} ryō` +
                      (res.fragments > 0 ? `, +${res.fragments} fragments` : "") +
                      "."
                  );
                }
              }}
              className={
                "h-7 rounded text-[9px] font-semibold transition-colors " +
                (claimed
                  ? "bg-emerald-600/70 text-white"
                  : reached
                    ? "bg-cyan-600 text-white hover:bg-cyan-500"
                    : "bg-slate-800 text-slate-600 cursor-not-allowed")
              }
            >
              {claimed ? "✓" : level}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function GuildsSection({ game }: { game: UseGameProgress }) {
  const membership = game.save.guild;
  const joined = membership?.guildId ?? null;
  const bonusTotal = joined
    ? (() => {
        const g = SAMPLE_GUILDS.find((x) => x.id === joined);
        return g ? Math.round(guildBonus(g) * 100) : 0;
      })()
    : 0;

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-baseline justify-between">
        <h3 className="text-lg font-semibold">Guildes</h3>
        {joined && (
          <span className="text-xs text-emerald-400">
            Bonus de guilde : +{bonusTotal} % de récompenses de quêtes
          </span>
        )}
      </div>
      {joined && membership && (
        <p className="mt-1 text-xs text-slate-400">
          Votre contribution : <span className="text-amber-300">{formatNumber(membership.contribution)} points</span>.
        </p>
      )}
      {joined && membership && <GuildQuestPanel game={game} membership={membership} />}
      {joined && membership && <GuildBossPanel game={game} membership={membership} />}
      <ul className="mt-3 grid gap-2 sm:grid-cols-3">
        {leaderboard(SAMPLE_GUILDS).map((g, i) => (
          <li key={g.id} className="rounded-xl bg-slate-800/50 p-3">
            <div className="flex items-baseline justify-between">
              <p className="font-medium">{g.name}</p>
              <span className="text-[10px] text-slate-500">#{i + 1}</span>
            </div>
            <p className="mt-0.5 text-xs italic text-slate-400">« {g.motto} »</p>
            <p className="mt-1 text-xs text-slate-500">
              [{g.tag}] · {g.members.length} membres · {formatNumber(guildTotalContribution(g))} points
            </p>
            <button
              onClick={() =>
                joined === g.id
                  ? game.actions.leaveCurrentGuild()
                  : game.actions.joinGuildById(g.id)
              }
              className={
                "mt-2 w-full rounded-lg px-3 py-1.5 text-xs font-medium transition-colors " +
                (joined === g.id
                  ? "bg-slate-700 hover:bg-slate-600"
                  : "bg-emerald-600 hover:bg-emerald-500")
              }
            >
              {joined === g.id ? "Quitter" : "Rejoindre"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export const EquipmentShopPreview = EQUIPMENT;
