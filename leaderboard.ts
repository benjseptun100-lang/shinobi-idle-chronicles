/**
 * Route API : classement global.
 * GET /api/leaderboard           -> classement des rivaux (mode démo embarqué)
 * GET /api/leaderboard?pseudo=..&power=..&level=.. -> classement fusionné avec le joueur
 *
 * La persistance s'appuie sur la table `leaderboard_entries` de
 * `db/schema.sql` via `DATABASE_URL` ; en son absence, le mode démo
 * répond avec les rivaux embarqués (`SAMPLE_LEADERBOARD`).
 */

import { createServerFileRoute } from "@tanstack/start/server";
import {
  SAMPLE_LEADERBOARD,
  mergeIntoLeaderboard,
  validateLeaderboardDto,
  toDomainEntries,
  type LeaderboardEntry,
  type ServerLeaderboardDto,
} from "../../lib/leaderboard.ts";

/** Accès base : à remplacer par le client PostgreSQL en production. */
async function withDatabase<T>(fn: null | (() => Promise<T> | T), fallback: () => T): Promise<T> {
  if (process.env.DATABASE_URL && fn) {
    return fn();
  }
  return fallback();
}

function dtoOf(entries: LeaderboardEntry[]): ServerLeaderboardDto {
  return {
    updatedAt: Date.now(),
    entries: entries.map((e) => ({
      pseudo: e.pseudo,
      level: e.level,
      power: e.power,
      guildTag: e.guildTag,
    })),
  };
}

export const Route = createServerFileRoute("/api/leaderboard").handler(async ({ request }) => {
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Méthode non autorisée." }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  const url = new URL(request.url);
  const pseudo = url.searchParams.get("pseudo");
  const power = Number(url.searchParams.get("power"));
  const level = Number(url.searchParams.get("level"));
  const guildTag = url.searchParams.get("guildTag");

  return withDatabase(null, () => undefined).then(() => {
    // Mode démo : classement embarqué. En production :
    // TODO SELECT pseudo, level, power, guild_tag FROM leaderboard_entries
    //      ORDER BY power DESC LIMIT 100
    const rivals = SAMPLE_LEADERBOARD;

    if (pseudo && Number.isFinite(power) && Number.isFinite(level)) {
      const self: LeaderboardEntry = {
        pseudo,
        level: Math.max(1, Math.floor(level)),
        power: Math.max(0, Math.floor(power)),
        guildTag: guildTag || null,
      };
      const view = mergeIntoLeaderboard(rivals, self);
      const dto = dtoOf(view.entries);
      const check = validateLeaderboardDto(dto);
      if (!check.ok) {
        return new Response(JSON.stringify({ error: check.error }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(
        JSON.stringify({ ...dto, selfRank: view.selfRank }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    const dto = dtoOf(rivals);
    const check = validateLeaderboardDto(dto);
    if (!check.ok) {
      return new Response(JSON.stringify({ error: check.error }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify(dto), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
});

export { validateLeaderboardDto, toDomainEntries };
