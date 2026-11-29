/**
 * Shinobi - Idle Chronicles :: guildes, réconciliation serveur.
 *
 * Logique pure de synchronisation entre l'état local (sauvegarde) et
 * l'état serveur (base `guilds` / `guild_members`). Les conflits de
 * contribution se résolvent toujours en faveur de la valeur maximale,
 * et un changement de guilde serveur fait foi.
 */

import type { Guild, GuildMembership } from "./guilds.ts";
import { guildBonus, guildTotalContribution, type GuildMember } from "./guilds.ts";

// ---------------------------------------------------------------------------
// DTO serveur
// ---------------------------------------------------------------------------

export interface ServerGuildMember {
  pseudo: string;
  level: number;
  contribution: number;
}

export interface ServerGuild {
  id: string;
  name: string;
  tag: string;
  motto: string;
  members: ServerGuildMember[];
}

/** Convertit un DTO serveur en guilde du domaine. */
export function toDomainGuild(server: ServerGuild): Guild {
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

/** Valide un DTO serveur : structure et bornes. */
export function validateServerGuild(raw: unknown): { ok: true; guild: ServerGuild } | { ok: false; error: string } {
  if (typeof raw !== "object" || raw === null) return { ok: false, error: "Guilde serveur invalide." };
  const g = raw as Record<string, unknown>;
  if (typeof g.id !== "string" || typeof g.name !== "string" || typeof g.tag !== "string") {
    return { ok: false, error: "Identifiants de guilde manquants." };
  }
  if (!Array.isArray(g.members)) return { ok: false, error: "Membres manquants." };
  const members: ServerGuildMember[] = [];
  for (const m of g.members) {
    const mm = m as Record<string, unknown>;
    if (typeof mm.pseudo !== "string" || typeof mm.level !== "number" || typeof mm.contribution !== "number") {
      return { ok: false, error: "Membre de guilde invalide." };
    }
    members.push({ pseudo: mm.pseudo, level: mm.level, contribution: mm.contribution });
  }
  return {
    ok: true,
    guild: { id: g.id, name: g.name, tag: g.tag, motto: typeof g.motto === "string" ? g.motto : "", members },
  };
}

// ---------------------------------------------------------------------------
// Réconciliation locale <-> serveur
// ---------------------------------------------------------------------------

export interface ReconcileResult {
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
export function reconcileMembership(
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

// ---------------------------------------------------------------------------
// Vues agrégées
// ---------------------------------------------------------------------------

/** Contribution du joueur dans les membres serveur (null si absent). */
export function serverContributionOf(guild: Guild, pseudo: string): number | null {
  const m = guild.members.find((x) => x.pseudo === pseudo);
  return m ? m.contribution : null;
}

/** Résumé de guilde pour l'affichage : effectif, bonus, total, rang du joueur. */
export function guildSummary(guild: Guild, pseudo: string): {
  members: number;
  bonusPercent: number;
  totalContribution: number;
  playerContribution: number | null;
} {
  const player = guild.members.find((m) => m.pseudo === pseudo) ?? null;
  return {
    members: guild.members.length,
    bonusPercent: Math.round(guildBonus(guild) * 100),
    totalContribution: guildTotalContribution(guild),
    playerContribution: player ? player.contribution : null,
  };
}

/** Fusionne des contributions provenant de plusieurs appareils : max. */
export function mergeContributions(contributions: number[]): number {
  return contributions.reduce((a, b) => Math.max(a, Math.max(0, b ?? 0)), 0);
}
