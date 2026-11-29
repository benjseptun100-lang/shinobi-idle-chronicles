import { describe, expect, it } from "vitest";
import { joinGuild, SAMPLE_GUILDS, type GuildMembership } from "../lib/guilds.ts";
import {
  guildSummary,
  mergeContributions,
  reconcileMembership,
  serverContributionOf,
  toDomainGuild,
  validateServerGuild,
  type ServerGuild,
} from "../lib/guilds-server.ts";
import {
  BALANCE_PRESETS,
  checkedPreset,
  presetConfig,
  validateGachaConfig,
  type GachaConfig,
} from "../lib/balance-config.ts";
import { GACHA } from "../lib/game.ts";

const DTO: ServerGuild = {
  id: "feu-cendre",
  name: "Feu sous la Cendre",
  tag: "FSC",
  motto: "Silence, puis l'orage.",
  members: [
    { pseudo: "Kaen", level: 34, contribution: 4200 },
    { pseudo: "Benji", level: 12, contribution: 500 },
  ],
};

describe("guildes serveur : DTO", () => {
  it("valide un DTO conforme et refuse les DTO invalides", () => {
    const ok = validateServerGuild(DTO);
    expect(ok.ok).toBe(true);
    expect(validateServerGuild(null).ok).toBe(false);
    expect(validateServerGuild({ id: "x", name: "y", tag: "z", members: "nope" }).ok).toBe(false);
    expect(
      validateServerGuild({
        ...DTO,
        members: [{ pseudo: "Kaen", level: "34", contribution: 4200 }],
      }).ok
    ).toBe(false);
  });

  it("convertit vers le domaine en normalisant les contributions", () => {
    const guild = toDomainGuild({
      ...DTO,
      members: [
        ...DTO.members,
        { pseudo: "Négatif", level: 5, contribution: -30 },
      ],
    });
    expect(guild.members[2].contribution).toBe(0);
  });
});

describe("guildes serveur : réconciliation", () => {
  const local: GuildMembership = { guildId: "feu-cendre", contribution: 800, joinedAt: 1 };

  it("retient la contribution maximale et calcule l'écart à pousser", () => {
    const guild = toDomainGuild(DTO);
    const r = reconcileMembership(local, guild, serverContributionOf(guild, "Benji"));
    expect(r.membership?.contribution).toBe(800); // max(800, 500)
    expect(r.pendingContribution).toBe(300);
  });

  it("ne rapporte rien quand le serveur est en avance", () => {
    const r = reconcileMembership(local, toDomainGuild(DTO), 2000);
    expect(r.membership?.contribution).toBe(2000);
    expect(r.pendingContribution).toBe(0);
  });

  it("conserve l'état local si la guilde serveur est introuvable", () => {
    const r = reconcileMembership(local, null, null);
    expect(r.membership).toEqual(local);
    expect(r.guild).toBeNull();
  });

  it("retourne null pour un joueur sans guilde", () => {
    expect(reconcileMembership(null, toDomainGuild(DTO), 0).membership).toBeNull();
  });
});

describe("guildes serveur : vues", () => {
  it("résume la guilde pour l'affichage", () => {
    const guild = toDomainGuild(DTO);
    const summary = guildSummary(guild, "Benji");
    expect(summary.members).toBe(2);
    expect(summary.playerContribution).toBe(500);
    expect(summary.totalContribution).toBe(4700);
    expect(summary.bonusPercent).toBe(2);
  });

  it("fusionne des contributions multi-appareils par maximum", () => {
    expect(mergeContributions([100, 250, 50])).toBe(250);
    expect(mergeContributions([])).toBe(0);
    expect(mergeContributions([-5, 0])).toBe(0);
  });
});

describe("équilibrage paramétrable", () => {
  it("le préréglage standard correspond au moteur", () => {
    const standard = presetConfig("standard");
    expect(standard.ssrRate).toBe(GACHA.SSR_RATE);
    expect(standard.pityLimit).toBe(GACHA.PITY_LIMIT);
  });

  it("les trois préréglages sont valides", () => {
    for (const name of Object.keys(BALANCE_PRESETS) as (keyof typeof BALANCE_PRESETS)[]) {
      const warnings = validateGachaConfig(BALANCE_PRESETS[name]);
      expect(warnings).toEqual([]);
      expect(checkedPreset(name).cost).toBeGreaterThan(0);
    }
  });

  it("signale les configurations incohérentes", () => {
    const broken: GachaConfig = {
      ssrRate: 0.9,
      srRate: 0.5,
      cost: 0,
      pityLimit: 1,
      fragmentsPerPull: 10,
      fragmentsPerMiss: 20,
    };
    const warnings = validateGachaConfig(broken);
    expect(warnings.length).toBeGreaterThanOrEqual(4);
    expect(() => checkedPreset("standard" as never)).not.toThrow();
  });

  it("assouplit ou durcit l'espérance SSR selon le préréglage", () => {
    const genereux = BALANCE_PRESETS.genereux;
    const difficile = BALANCE_PRESETS.difficile;
    // Le préréglage généreux doit offrir une meilleure espérance.
    const eGenereux = (1 - Math.pow(1 - genereux.ssrRate, genereux.pityLimit)) / genereux.ssrRate;
    const eDifficile = (1 - Math.pow(1 - difficile.ssrRate, difficile.pityLimit)) / difficile.ssrRate;
    expect(eGenereux).toBeLessThan(eDifficile);
  });
});
