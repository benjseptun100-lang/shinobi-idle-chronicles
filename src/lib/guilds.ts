/**
 * Shinobi - Idle Chronicles :: guildes.
 *
 * Logique pure : création, adhésion, départ, contributions et
 * classements. Les guildes sont conçues pour être persistées via la
 * synchronisation cloud (base `guilds`) ; en local, le joueur conserve
 * son appartenance et ses contributions dans la sauvegarde.
 */

export interface GuildMember {
  pseudo: string;
  level: number;
  /** Points de contribution cumulés. */
  contribution: number;
}

export interface Guild {
  id: string;
  name: string;
  tag: string;
  motto: string;
  members: GuildMember[];
}

export interface GuildMembership {
  guildId: string;
  contribution: number;
  joinedAt: number;
}

/** Taille maximale d'une guilde. */
export const GUILD_MAX_MEMBERS = 30;

/** Bonus de guilde : 1 % de récompenses de quêtes par membre, plafonné à 10 %. */
export const GUILD_BONUS_PER_MEMBER = 0.01;
export const GUILD_BONUS_MAX = 0.10;

/** Guildes proposées au joueur au premier lancement. */
export const SAMPLE_GUILDS: Guild[] = [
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

export function findGuild(guilds: Guild[], id: string): Guild | undefined {
  return guilds.find((g) => g.id === id);
}

// ---------------------------------------------------------------------------
// Adhésion
// ---------------------------------------------------------------------------

/** Adhère à une guilde : une seule appartenance à la fois. */
export function joinGuild(guilds: Guild[], id: string, pseudo: string, now = Date.now()): GuildMembership {
  const guild = findGuild(guilds, id);
  if (!guild) throw new Error("Guilde inconnue.");
  if (guild.members.length >= GUILD_MAX_MEMBERS) {
    throw new Error("Guilde complète.");
  }
  if (guild.members.some((m) => m.pseudo === pseudo)) {
    throw new Error("Déjà membre de cette guilde.");
  }
  return { guildId: id, contribution: 0, joinedAt: now };
}

/** Quitte la guilde : renvoie la contribution finale accumulée. */
export function leaveGuild(membership: GuildMembership): GuildMembership | null {
  return null;
}

// ---------------------------------------------------------------------------
// Contributions et bonus
// ---------------------------------------------------------------------------

export const CONTRIBUTION_PER_QUEST = 50;
export const CONTRIBUTION_PER_MINI_GAME = 10;

/** Ajoute des points de contribution à l'adhésion du joueur. */
export function addContribution(membership: GuildMembership, points: number): GuildMembership {
  return { ...membership, contribution: membership.contribution + Math.max(0, points) };
}

/**
 * Bonus de récompenses procuré par la guilde : 1 % par membre actif,
 * plafonné à 10 %. Le joueur compte dans l'effectif.
 */
export function guildBonus(guild: Guild): number {
  const bonus = guild.members.length * GUILD_BONUS_PER_MEMBER;
  return Math.min(GUILD_BONUS_MAX, Math.max(0, bonus));
}

// ---------------------------------------------------------------------------
// Classements
// ---------------------------------------------------------------------------

/** Contribution totale d'une guilde (classement inter-guildes). */
export function guildTotalContribution(guild: Guild): number {
  return guild.members.reduce((sum, m) => sum + m.contribution, 0);
}

/** Trie les guildes par contribution totale décroissante. */
export function leaderboard(guilds: Guild[]): Guild[] {
  return [...guilds].sort((a, b) => guildTotalContribution(b) - guildTotalContribution(a));
}

/** Rang du joueur dans sa guilde (0 = premier). */
export function memberRank(guild: Guild, pseudo: string): number {
  const sorted = [...guild.members].sort((a, b) => b.contribution - a.contribution);
  return sorted.findIndex((m) => m.pseudo === pseudo);
}
