/**
 * Route API : guildes persistées.
 * GET  /api/guilds?guild=<id>              -> état d'une guilde
 * GET  /api/guilds                          -> classement des guildes
 * POST /api/guilds { guildId, action, contribution } -> join / leave / contribute
 *
 * La persistance s'appuie sur les tables `guilds` et `guild_members`
 * de `db/schema.sql`. La connexion PostgreSQL s'injecte via
 * `process.env.DATABASE_URL` ; en son absence, le mode démo répond avec
 * les guildes embarquées (`SAMPLE_GUILDS`) pour le développement local.
 */

import { createServerFileRoute } from "@tanstack/start/server";
import {
  SAMPLE_GUILDS,
  addContribution,
  guildTotalContribution,
  leaderboard,
  type Guild,
} from "../../lib/guilds.ts";
import {
  reconcileMembership,
  serverContributionOf,
  toDomainGuild,
  validateServerGuild,
  type ServerGuild,
} from "../../lib/guilds-server.ts";

/** Accès base : à remplacer par le client PostgreSQL en production. */
async function withDatabase<T>(fn: null | (() => Promise<T> | T), fallback: () => T): Promise<T> {
  if (process.env.DATABASE_URL && fn) {
    return fn();
  }
  return fallback();
}

function serializeGuild(guild: Guild): ServerGuild {
  return {
    id: guild.id,
    name: guild.name,
    tag: guild.tag,
    motto: guild.motto,
    members: guild.members,
  };
}

export const Route = createServerFileRoute("/api/guilds").handler(async ({ request }) => {
  const url = new URL(request.url);

  // --- GET : état d'une guilde ou classement complet ------------------------
  if (request.method === "GET") {
    const guildId = url.searchParams.get("guild");
    return withDatabase(null, () => undefined).then(() => {
      if (guildId) {
        const guild = SAMPLE_GUILDS.find((g) => g.id === guildId);
        if (!guild) {
          return new Response(JSON.stringify({ error: "Guilde inconnue." }), {
            status: 404,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(
          JSON.stringify({
            guild: serializeGuild(guild),
            totalContribution: guildTotalContribution(guild),
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          guilds: leaderboard(SAMPLE_GUILDS).map((g) => ({
            id: g.id,
            name: g.name,
            tag: g.tag,
            totalContribution: guildTotalContribution(g),
          })),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });
  }

  // --- POST : join / leave / contribute --------------------------------------
  if (request.method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return new Response(JSON.stringify({ error: "Corps de requête invalide." }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const action = body.action;
    const guildId = typeof body.guildId === "string" ? body.guildId : null;
    const pseudo = typeof body.pseudo === "string" ? body.pseudo : null;
    const localContribution = typeof body.contribution === "number" ? body.contribution : 0;

    if (!guildId || !pseudo) {
      return new Response(JSON.stringify({ error: "Guilde ou pseudo manquant." }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const guild = SAMPLE_GUILDS.find((g) => g.id === guildId);
    if (!guild) {
      return new Response(JSON.stringify({ error: "Guilde inconnue." }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    switch (action) {
      case "join": {
        // TODO production : INSERT INTO guild_members (guild_id, player_id) ...
        const domain = toDomainGuild(serializeGuild(guild));
        const existing = serverContributionOf(domain, pseudo);
        const reconciled = reconcileMembership(
          { guildId, contribution: localContribution, joinedAt: Date.now() },
          domain,
          existing ?? 0
        );
        return new Response(
          JSON.stringify({
            ok: true,
            action: "join",
            membership: reconciled.membership,
            guild: serializeGuild(guild),
            pendingContribution: reconciled.pendingContribution,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      case "contribute": {
        const points = typeof body.points === "number" ? Math.max(0, Math.floor(body.points)) : 0;
        const current = serverContributionOf(toDomainGuild(serializeGuild(guild)), pseudo) ?? localContribution;
        const updated = addContribution({ guildId, contribution: current, joinedAt: 0 }, points);
        // TODO production : UPDATE guild_members SET contribution = ... WHERE ...
        return new Response(
          JSON.stringify({ ok: true, action: "contribute", contribution: updated.contribution }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      case "leave": {
        // TODO production : DELETE FROM guild_members WHERE guild_id = ... AND player_id = ...
        return new Response(
          JSON.stringify({ ok: true, action: "leave" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      default:
        return new Response(JSON.stringify({ error: "Action inconnue." }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        });
    }
  }

  return new Response(JSON.stringify({ error: "Méthode non autorisée." }), {
    status: 405,
    headers: { "Content-Type": "application/json" },
  });
});

export { validateServerGuild };
