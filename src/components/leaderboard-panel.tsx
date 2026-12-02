/**
 * Classement global : score de puissance du joueur, ligue, rang mondial
 * fusionné avec les rivaux (mode démo embarqué, serveur /api/leaderboard
 * en production).
 */

import { useEffect, useState } from "react";
import type { UseGameProgress } from "../hooks/use-game-progress.ts";
import { TITLES, findTitle, titleUnlocked } from "../lib/rpg.ts";
import {
  computePowerScore,
  mergeIntoLeaderboard,
  powerTier,
  SAMPLE_LEADERBOARD,
  toDomainEntries,
  validateLeaderboardDto,
  type LeaderboardEntry,
  type ServerLeaderboardDto,
} from "../lib/leaderboard.ts";

const AVATAR_COLORS = ["#fbbf24", "#38bdf8", "#34d399", "#f472b6", "#a78bfa", "#ef4444"];

function formatNumber(n: number): string {
  return n.toLocaleString("fr-FR");
}

export default function LeaderboardPanel({ game }: { game: UseGameProgress }) {
  const { save } = game;
  const [serverEntries, setServerEntries] = useState<LeaderboardEntry[] | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  // Best effort : récupération du classement serveur si disponible.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/leaderboard")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((body: unknown) => {
        if (cancelled) return;
        if (!validateLeaderboardDto(body).ok) {
          setServerError("Format distant invalide.");
          return;
        }
        setServerEntries(toDomainEntries(body as ServerLeaderboardDto));
      })
      .catch((e: unknown) => {
        if (!cancelled) setServerError(e instanceof Error ? e.message : "Erreur réseau.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const breakdown = computePowerScore(save.player, save.missions.cleared.length);
  const tier = powerTier(breakdown.total);
  const guildTag =
    save.guild != null
      ? // Les guildes de référence portent un tag court.
        (["SKU", "VNT", "FSC", "PAP"].includes(save.guild.guildId)
          ? save.guild.guildId
          : save.guild.guildId.slice(0, 3).toUpperCase())
      : null;

  const self: LeaderboardEntry = {
    pseudo: save.player.pseudo,
    level: save.player.level,
    power: breakdown.total,
    guildTag,
  };
  const rivals = serverEntries ?? SAMPLE_LEADERBOARD;
  const view = mergeIntoLeaderboard(rivals, self);
  const title = save.profile.titleId ? findTitle(save.profile.titleId) : undefined;

  return (
    <div className="space-y-4">
      {/* Score de puissance */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Score de puissance</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Le classement agrège votre niveau, votre collection (grades et affinités
              compris), vos missions accomplies et votre trésorerie.
            </p>
          </div>
          <span
            className="rounded-lg px-3 py-1.5 text-sm font-bold text-slate-950"
            style={{ background: save.profile.color }}
          >
            {tier.label}
          </span>
        </div>
        <p className="mt-3 text-3xl font-bold text-amber-300">
          {formatNumber(breakdown.total)}
        </p>
        <ul className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <li className="rounded-lg bg-slate-800/50 p-2">
            <span className="text-slate-500">Niveau</span>
            <p className="mt-0.5 font-medium">{formatNumber(breakdown.levelScore)}</p>
          </li>
          <li className="rounded-lg bg-slate-800/50 p-2">
            <span className="text-slate-500">Collection</span>
            <p className="mt-0.5 font-medium">{formatNumber(breakdown.collectionScore)}</p>
          </li>
          <li className="rounded-lg bg-slate-800/50 p-2">
            <span className="text-slate-500">Missions</span>
            <p className="mt-0.5 font-medium">{formatNumber(breakdown.missionScore)}</p>
          </li>
          <li className="rounded-lg bg-slate-800/50 p-2">
            <span className="text-slate-500">Trésorerie</span>
            <p className="mt-0.5 font-medium">{formatNumber(breakdown.economyScore)}</p>
          </li>
        </ul>
      </section>

      {/* Classement mondial */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Classement mondial</h2>
          <span className="text-xs text-amber-300">
            Votre rang : #{view.selfRank} / {view.entries.length}
          </span>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          {serverEntries
            ? "Classement serveur /api/leaderboard."
            : "Mode démo : rivaux de référence embarqués ; le serveur prendra le relais en production."}
          {serverError && <span className="ml-1 text-slate-600">({serverError})</span>}
        </p>
        <ul className="mt-3 space-y-1.5">
          {view.entries.map((e, i) => (
            <li
              key={`${e.pseudo}-${i}`}
              className={
                "flex items-center gap-3 rounded-xl px-3 py-2 text-sm " +
                (e.isSelf ? "bg-amber-500/15 ring-1 ring-amber-500/50" : "bg-slate-800/40")
              }
            >
              <span
                className={
                  "w-7 text-center font-bold " +
                  (i === 0 ? "text-amber-300" : i < 3 ? "text-slate-200" : "text-slate-500")
                }
              >
                {i + 1}
              </span>
              <span className="flex-1 truncate">
                {e.pseudo}
                {e.isSelf && title && (
                  <span className="ml-2 text-[11px] text-amber-300">{title.label}</span>
                )}
              </span>
              {e.guildTag && (
                <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300">
                  {e.guildTag}
                </span>
              )}
              <span className="text-xs text-slate-400">niv. {e.level}</span>
              <span className="w-20 text-right font-semibold text-amber-200">
                {formatNumber(e.power)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Personnalisation */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h2 className="text-lg font-semibold">Personnalisation</h2>
        <p className="mt-1 text-xs text-slate-400">
          Avatar, couleur d'accent et titre affichés sur votre profil et dans le classement.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-800 text-2xl"
            style={{
              boxShadow: `0 0 0 2px ${save.profile.color}, 0 0 16px ${save.profile.color}55`,
            }}
          >
            {save.profile.avatar}
          </div>
          <div className="flex gap-1.5">
            {AVATAR_COLORS.map((c) => (
              <button
                key={c}
                onClick={() => game.actions.setProfile({ color: c })}
                aria-label={`Couleur ${c}`}
                className={
                  "h-8 w-8 rounded-full transition-transform hover:scale-110 " +
                  (save.profile.color === c ? "ring-2 ring-white ring-offset-2 ring-offset-slate-950" : "")
                }
                style={{ background: c }}
              />
            ))}
          </div>
        </div>
        <div className="mt-4">
          <p className="text-xs font-medium text-slate-300">Titre</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {TITLES.map((t) => {
              const unlocked = titleUnlocked(t, save.player.level, {
                achievements: save.achievements.unlocked,
                codexClaimed: save.codex.claimed,
                inGuild: save.guild !== null,
                chronicle: save.chronicle,
              });
              const active = save.profile.titleId === t.id;
              const hint = t.hint
                ? ` ${t.hint}`
                : t.minLevel > 1
                  ? ` (niv. ${t.minLevel})`
                  : " (exploit requis)";
              return (
                <button
                  key={t.id}
                  disabled={!unlocked}
                  onClick={() => game.actions.setProfile({ titleId: active ? null : t.id })}
                  className={
                    "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors " +
                    (active
                      ? "bg-amber-500 text-slate-950"
                      : unlocked
                        ? "bg-slate-700 text-slate-200 hover:bg-slate-600"
                        : "bg-slate-800 text-slate-600 cursor-not-allowed")
                  }
                >
                  {unlocked ? t.label : `🔒 ${t.label}${hint}`}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
