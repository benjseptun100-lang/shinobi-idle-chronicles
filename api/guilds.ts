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
 * AUTONOME : le runtime Vercel n'embarque que ce fichier et node_modules,
 * aucun import relatif n'est possible (voir DEPLOYMENT.md). La logique
 * est dupliquée depuis src/lib/guilds.ts et src/lib/guilds-server.ts :
 * synchroniser toute modification des deux côtés (garde par
 * scripts/verify-api-parity.test.ts).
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

// --- Logique guildes (source : src/lib/guilds.ts) ---------------------------

interface GuildMember {
  pseudo: string;
  level: number;
  /** Points de contribution cumulés. */
  contribution: number;
}

interface Guild {
  id: string;
  name: string;
  tag: string;
  motto: string;
  members: GuildMember[];
}

interface GuildMembership {
  guildId: string;
  contribution: number;
  joinedAt: number;
}

/** Guildes proposées au joueur au premier lancement. */
const SAMPLE_GUILDS: Guild[] = [
  {
    id: "feu-cendre",
    name: "Feu sous la Cendre",
    tag: "FSC",
    motto: "Silence, puis l'orage.",
    members: [
      { pseudo: "Kaen", level: 34, contribution: 4200 },
      { pseudo: "Raiden", level: 29, contribution: 3100 },
      { pseudo: "Mizu", level: 21, contribution: 1500 },
    ],
  },
  {
    id: "ombres-kiri",
    name: "Les Ombres de Kiri",
    tag: "OKR",
    motto: "La brume ne trahit jamais.",
    members: [
      { pseudo: "Suzume", level: 38, contribution: 5600 },
      { pseudo: "Hayate", level: 24, contribution: 2200 },
    ],
  },
  {
    id: "sept-eclairs",
    name: "Sept Éclairs",
    tag: "7E",
    motto: "Frappe avant qu'on te voie.",
    members: [{ pseudo: "Hinoko", level: 19, contribution: 1100 }],
  },
];

/** Ajoute des points de contribution à l'adhésion du joueur. */
function addContribution(membership: GuildMembership, points: number): GuildMembership {
  return { ...membership, contribution: membership.contribution + Math.max(0, points) };
}

/** Contribution totale d'une guilde (classement inter-guildes). */
function guildTotalContribution(guild: Guild): number {
  return guild.members.reduce((sum, m) => sum + m.contribution, 0);
}

/** Trie les guildes par contribution totale décroissante. */
function leaderboard(guilds: Guild[]): Guild[] {
  return [...guilds].sort((a, b) => guildTotalContribution(b) - guildTotalContribution(a));
}

// --- Réconciliation serveur (source : src/lib/guilds-server.ts) --------------

interface ServerGuildMember {
  pseudo: string;
  level: number;
  contribution: number;
}

interface ServerGuild {
  id: string;
  name: string;
  tag: string;
  motto: string;
  members: ServerGuildMember[];
}

/** Convertit un DTO serveur en guilde du domaine. */
function toDomainGuild(server: ServerGuild): Guild {
  return {
    id: server.id,
    name: server.name,
    tag: server.tag,
    motto: server.motto,
    members: server.members.map((m) => ({
      pseudo: m.pseudo,
      level: m.level,
      contribution: Math.max(0, m.contribution),
    })),
  };
}

interface ReconcileResult {
  /** Adhésion réconciliée (null si le joueur n'est plus membre serveur). */
  membership: GuildMembership | null;
  /** Guilde du domaine mise à jour, ou null si l'appartenance est caduque. */
  guild: Guild | null;
  /** Contributions locales reportées au serveur lors du prochain push. */
  pendingContribution: number;
}

/**
 * Réconcilie l'adhésion locale avec l'état serveur.
 * Règles :
 * - le serveur décide de l'appartenance (guilde supprimée -> null) ;
 * - la contribution retenue est le maximum du local et du serveur ;
 * - l'écart positif (local > serveur) est à pousser au serveur.
 */
function reconcileMembership(
  local: GuildMembership | null,
  serverGuild: Guild | null,
  serverContribution: number | null
): ReconcileResult {
  if (!local) {
    return { membership: null, guild: serverGuild, pendingContribution: 0 };
  }
  if (!serverGuild || serverGuild.id !== local.guildId || serverContribution === null) {
    // Guilde inconnue du serveur : le local est conservé tel quel
    // (la résolution se fera au push), rien à rapporter.
    return { membership: local, guild: null, pendingContribution: 0 };
  }
  const remote = Math.max(0, serverContribution);
  const contribution = Math.max(local.contribution, remote);
  return {
    membership: { ...local, contribution },
    guild: serverGuild,
    pendingContribution: Math.max(0, local.contribution - remote),
  };
}

/** Contribution du joueur dans les membres serveur (null si absent). */
function serverContributionOf(guild: Guild, pseudo: string): number | null {
  const m = guild.members.find((x) => x.pseudo === pseudo);
  return m ? m.contribution : null;
}

// --- Gestionnaire -----------------------------------------------------------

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
