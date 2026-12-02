/**
 * Statistiques de carrière : synthèse lisible de la progression du joueur
 * (compteurs de quêtes, collection, missions, succès, records, guilde).
 * Toutes les valeurs proviennent de la sauvegarde : aucune donnée dérivée
 * n'est recalculée côté serveur.
 */

import type { UseGameProgress } from "../hooks/use-game-progress.ts";
import { rankForLevel } from "../lib/rpg.ts";
import { EVENT_POOL } from "../lib/events.ts";
import { MINI_GAMES } from "../lib/mini-games.ts";
import { SAMPLE_GUILDS } from "../lib/guilds.ts";

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-slate-100">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export default function CareerStats({ game }: { game: UseGameProgress }) {
  const { save } = game;
  const rank = rankForLevel(save.player.level);
  const counters = save.quests.counters;
  const fiveStars = save.player.ninjas.filter(
    (id) => (save.player.ninjaGrades[id] ?? 1) >= 5
  ).length;
  const guild = save.guild
    ? SAMPLE_GUILDS.find((g) => g.id === save.guild?.guildId)
    : undefined;
  const eventHistory = Object.entries(save.eventHistory)
    .map(([id, count]) => ({
      event: EVENT_POOL.find((e) => e.id === id),
      count,
    }))
    .filter((x) => x.event !== undefined && x.count > 0)
    .sort((a, b) => b.count - a.count);

  return (
    <div>
      <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-400">
        Statistiques de carrière
      </h3>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        <Stat
          label="Rang"
          value={rank.name}
          hint={`Niveau ${save.player.level}`}
        />
        <Stat label="Exp cumulée" value={counters.exp_cumule.toLocaleString("fr-FR")} />
        <Stat label="Invocations" value={counters.invocations.toLocaleString("fr-FR")} />
        <Stat label="Victoires" value={counters.victoires.toLocaleString("fr-FR")} />
        <Stat label="Mini-jeux joués" value={counters.mini_jeux.toLocaleString("fr-FR")} />
        <Stat
          label="Objectifs d'événement"
          value={counters.objectifs_evenement.toLocaleString("fr-FR")}
          hint={counters.convergences > 0 ? `${counters.convergences.toLocaleString("fr-FR")} sous Convergence` : undefined}
        />
        <Stat
          label="Missions accomplies"
          value={save.missions.cleared.length}
          hint="rang D à S"
        />
        <Stat
          label="Ninjas possédés"
          value={`${save.player.ninjas.length} / 16`}
          hint={`${fiveStars} au grade 5★`}
        />
        <Stat
          label="Succès débloqués"
          value={save.achievements.unlocked.length}
          hint={`${save.achievements.claimed.length} récompenses réclamées`}
        />
        <Stat
          label="Paliers du codex"
          value={save.codex.claimed.length}
          hint="réclamés"
        />
        <Stat
          label="Série de connexion"
          value={`${save.streak.count} jour${save.streak.count > 1 ? "s" : ""}`}
        />
        <Stat
          label="Guilde"
          value={guild ? guild.name : "Aucune"}
          hint={
            save.guild
              ? `${save.guild.contribution.toLocaleString("fr-FR")} points de contribution`
              : "rejoignez une guilde depuis le Hub"
          }
        />
        <Stat
          label="Trésorerie"
          value={save.player.ryo.toLocaleString("fr-FR")}
          hint={`${save.player.fragments.toLocaleString("fr-FR")} fragments`}
        />
      </div>

      <h4 className="mt-6 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Records des mini-jeux
      </h4>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {MINI_GAMES.map((m) => (
          <div
            key={m.id}
            className="flex items-baseline justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2"
          >
            <span className="text-xs text-slate-400">{m.name}</span>
            <span className="text-sm font-semibold text-amber-300">
              {save.miniGames[m.id] !== undefined
                ? save.miniGames[m.id].toLocaleString("fr-FR")
                : "—"}
            </span>
          </div>
        ))}
      </div>

      {eventHistory.length > 0 ? (
        <>
          <h4 className="mt-6 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Historique des événements
          </h4>
          <div className="mt-2 flex flex-wrap gap-2">
            {eventHistory.map(({ event, count }) => (
              <span
                key={event!.id}
                className="rounded-full border border-fuchsia-500/30 bg-fuchsia-950/40 px-2.5 py-1 text-xs text-slate-300"
              >
                {event!.icon} {event!.name} ×{count}
              </span>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
