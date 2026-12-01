/**
 * Fonction Vercel : classement global.
 * GET /api/leaderboard           -> classement des rivaux (mode démo embarqué)
 * GET /api/leaderboard?pseudo=..&power=..&level=.. -> classement fusionné avec le joueur
 *
 * La persistance s'appuie sur la table `leaderboard_entries` de
 * `db/schema.sql` via `DATABASE_URL` ; en son absence, le mode démo
 * répond avec les rivaux embarqués (`SAMPLE_LEADERBOARD`).
 *
 * AUTONOME : le runtime Vercel n'embarque que ce fichier et node_modules,
 * aucun import relatif n'est possible (voir DEPLOYMENT.md). La logique
 * est dupliquée depuis src/lib/leaderboard.ts : synchroniser toute
 * modification des deux côtés (garde par scripts/verify-api-parity.test.ts).
 */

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

// --- Logique classement (source : src/lib/leaderboard.ts) --------------------

interface LeaderboardEntry {
  pseudo: string;
  level: number;
  power: number;
  /** Tag de guilde, si le joueur en affiche une. */
  guildTag: string | null;
  /** Marqueur local : l'entrée représente le joueur courant. */
  isSelf?: boolean;
}

/** Rivaux de référence du mode démo (serveur en production). */
const SAMPLE_LEADERBOARD: LeaderboardEntry[] = [
  { pseudo: "Shinra no Kage", level: 41, power: 18_400, guildTag: "SKU" },
  { pseudo: "Ayame du Vent", level: 36, power: 15_250, guildTag: "VNT" },
  { pseudo: "Gorō l'Ours", level: 33, power: 13_100, guildTag: "SKU" },
  { pseudo: "Rin des Flammes", level: 29, power: 11_050, guildTag: "FSC" },
  { pseudo: "Jūrō le Sage", level: 26, power: 9_320, guildTag: "PAP" },
  { pseudo: "Denbeï le Rusé", level: 21, power: 7_140, guildTag: null },
  { pseudo: "Kuma le Taciturne", level: 17, power: 5_480, guildTag: "VNT" },
  { pseudo: "Sora l'Apprentie", level: 12, power: 3_690, guildTag: "FSC" },
];

interface LeaderboardView {
  /** Entrées triées par puissance décroissante. */
  entries: LeaderboardEntry[];
  /** Rang du joueur courant (1 = premier). */
  selfRank: number;
}

/**
 * Fusionne l'entrée du joueur courant dans le classement et calcule son
 * rang. Les égalités de puissance tranchent par niveau, puis
 * alphabétiquement, pour un ordre déterministe et testable.
 */
function mergeIntoLeaderboard(rivals: LeaderboardEntry[], self: LeaderboardEntry): LeaderboardView {
  const entries = [...rivals, { ...self, isSelf: true }].sort((a, b) => {
    if (b.power !== a.power) return b.power - a.power;
    if (b.level !== a.level) return b.level - a.level;
    return a.pseudo.localeCompare(b.pseudo, "fr");
  });
  return {
    entries,
    selfRank: entries.findIndex((e) => e.isSelf) + 1,
  };
}

interface ServerLeaderboardDto {
  updatedAt: number;
  entries: Array<{ pseudo: string; level: number; power: number; guildTag: string | null }>;
}

/** Valide un DTO de classement reçu du serveur. */
function validateLeaderboardDto(dto: unknown): { ok: boolean; error?: string } {
  if (typeof dto !== "object" || dto === null) return { ok: false, error: "Corps invalide." };
  const d = dto as Partial<ServerLeaderboardDto>;
  if (typeof d.updatedAt !== "number" || !Number.isFinite(d.updatedAt)) {
    return { ok: false, error: "Horodatage invalide." };
  }
  if (!Array.isArray(d.entries)) return { ok: false, error: "Liste des entrées invalide." };
  for (const e of d.entries) {
    if (typeof e !== "object" || e === null) return { ok: false, error: "Entrée invalide." };
    const entry = e as Partial<LeaderboardEntry>;
    if (
      typeof entry.pseudo !== "string" ||
      !entry.pseudo.trim() ||
      typeof entry.level !== "number" ||
      typeof entry.power !== "number" ||
      (entry.guildTag !== null && typeof entry.guildTag !== "string")
    ) {
      return { ok: false, error: "Champs d'entrée invalides." };
    }
  }
  return { ok: true };
}

// --- Gestionnaire -----------------------------------------------------------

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
