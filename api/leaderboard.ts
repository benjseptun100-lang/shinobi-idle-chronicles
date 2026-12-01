/**
 * Fonction Vercel : classement global.
 * GET /api/leaderboard           -> classement des rivaux (mode démo embarqué)
 * GET /api/leaderboard?pseudo=..&power=..&level=.. -> classement fusionné avec le joueur
 *
 * La persistance s'appuie sur la table `leaderboard_entries` de
 * `db/schema.sql` via `DATABASE_URL` ; en son absence, le mode démo
 * répond avec les rivaux embarqués (`SAMPLE_LEADERBOARD`).
 *
 * Style d'invocation classique Vercel (req, res) : le runtime zero-config
 * appelle les fonctions api/* avec (VercelRequest, VercelResponse).
 */

import {
  SAMPLE_LEADERBOARD,
  mergeIntoLeaderboard,
  validateLeaderboardDto,
  toDomainEntries,
  type LeaderboardEntry,
  type ServerLeaderboardDto,
} from "../src/lib/leaderboard.ts";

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

export default async function handler(req: VercelReq, res: VercelRes): Promise<void> {
  if (req.method !== "GET") {
    res.status(405).json({ error: "Méthode non autorisée." });
    return;
  }

  const query = req.query ?? {};
  const one = (key: string): string | null => {
    const v = query[key];
    if (v === undefined) return null;
    return Array.isArray(v) ? (v[0] ?? null) : v;
  };
  const pseudo = one("pseudo");
  const power = Number(one("power"));
  const level = Number(one("level"));
  const guildTag = one("guildTag");

  await withDatabase(null, () => undefined);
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
      res.status(500).json({ error: check.error });
      return;
    }
    res.status(200).json({ ...dto, selfRank: view.selfRank });
    return;
  }

  const dto = dtoOf(rivals);
  const check = validateLeaderboardDto(dto);
  if (!check.ok) {
    res.status(500).json({ error: check.error });
    return;
  }
  res.status(200).json(dto);
}
