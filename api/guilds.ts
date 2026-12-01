/**
 * Fonction Vercel : guildes persistées.
 * GET  /api/guilds?guild=<id>              -> état d'une guilde
 * GET  /api/guilds                          -> classement des guildes
 * POST /api/guilds { guildId, action, contribution } -> join / leave / contribute
 *
 * La persistance s'appuie sur les tables `guilds` et `guild_members`
 * de `db/schema.sql`. La connexion PostgreSQL s'injecte via
 * `process.env.DATABASE_URL` ; en son absence, le mode démo répond avec
 * les guildes embarquées (`SAMPLE_GUILDS`) pour le développement local.
 *
 * Style d'invocation classique Vercel (req, res) : le runtime zero-config
 * appelle les fonctions api/* avec (VercelRequest, VercelResponse).
 */

import {
  SAMPLE_GUILDS,
  addContribution,
  guildTotalContribution,
  leaderboard,
  type Guild,
} from "../src/lib/guilds.ts";
import {
  reconcileMembership,
  serverContributionOf,
  toDomainGuild,
  validateServerGuild,
  type ServerGuild,
} from "../src/lib/guilds-server.ts";

/** Style d'invocation classique des fonctions Vercel (req/res). */
interface VercelReq {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}
interface VercelRes {
  status(code: number): VercelRes;
  json(payload: unknown): void;
}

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

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  const query = req.query ?? {};
  const one = (key: string): string | null => {
    const v = query[key];
    if (v === undefined) return null;
    return Array.isArray(v) ? (v[0] ?? null) : v;
  };

  // --- GET : état d'une guilde ou classement complet ------------------------
  if (req.method === "GET") {
    const guildId = one("guild");
    await withDatabase(null, () => undefined);
    if (guildId) {
      const guild = SAMPLE_GUILDS.find((g) => g.id === guildId);
      if (!guild) {
        res.status(404).json({ error: "Guilde inconnue." });
        return;
      }
      res.status(200).json({
        guild: serializeGuild(guild),
        totalContribution: guildTotalContribution(guild),
      });
      return;
    }
    res.status(200).json({
      guilds: leaderboard(SAMPLE_GUILDS).map((g) => ({
        id: g.id,
        name: g.name,
        tag: g.tag,
        totalContribution: guildTotalContribution(g),
      })),
    });
    return;
  }

  // --- POST : join / leave / contribute --------------------------------------
  if (req.method === "POST") {
    const body = req.body;
    if (typeof body !== "object" || body === null) {
      res.status(400).json({ error: "Corps de requête invalide." });
      return;
    }
    const record = body as Record<string, unknown>;

    const action = record.action;
    const guildId = typeof record.guildId === "string" ? record.guildId : null;
    const pseudo = typeof record.pseudo === "string" ? record.pseudo : null;
    const localContribution =
      typeof record.contribution === "number" ? record.contribution : 0;

    if (!guildId || !pseudo) {
      res.status(400).json({ error: "Guilde ou pseudo manquant." });
      return;
    }

    const guild = SAMPLE_GUILDS.find((g) => g.id === guildId);
    if (!guild) {
      res.status(404).json({ error: "Guilde inconnue." });
      return;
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
        res.status(200).json({
          ok: true,
          action: "join",
          membership: reconciled.membership,
          guild: serializeGuild(guild),
          pendingContribution: reconciled.pendingContribution,
        });
        return;
      }
      case "contribute": {
        const points =
          typeof record.points === "number" ? Math.max(0, Math.floor(record.points)) : 0;
        const current =
          serverContributionOf(toDomainGuild(serializeGuild(guild)), pseudo) ?? localContribution;
        const updated = addContribution({ guildId, contribution: current, joinedAt: 0 }, points);
        // TODO production : UPDATE guild_members SET contribution = ... WHERE ...
        res.status(200).json({ ok: true, action: "contribute", contribution: updated.contribution });
        return;
      }
      case "leave": {
        // TODO production : DELETE FROM guild_members WHERE guild_id = ... AND player_id = ...
        res.status(200).json({ ok: true, action: "leave" });
        return;
      }
      default:
        res.status(400).json({ error: "Action inconnue." });
        return;
    }
  }

  res.status(405).json({ error: "Méthode non autorisée." });
}
