import { describe, expect, it } from "vitest";
import { createDefaultState } from "../lib/game.ts";
import {
  GUILD_BOSS_POOL,
  bossDamagePerVictory,
  claimGuildBoss,
  createGuildBossState,
  damageGuildBoss,
  guildBossFor,
  rollGuildBoss,
} from "../lib/guild-boss.ts";

describe("boss de guilde hebdomadaire", () => {
  const t = Date.now();

  it("fait tourner un boss par semaine ISO, déterministe", () => {
    const boss = guildBossFor(t);
    expect(GUILD_BOSS_POOL).toContain(boss);
    expect(guildBossFor(t).id).toBe(boss.id);
  });

  it("inflige des dégâts par victoire puis se réclame une fois", () => {
    const boss = guildBossFor(t);
    const player = { ...createDefaultState(0), level: 10 };
    expect(bossDamagePerVictory(player)).toBe(350);
    let st = createGuildBossState(t);
    expect(st.hp).toBe(boss.hpMax);
    const membership = { guildId: "g1", contribution: 0, joinedAt: 0 };
    const hits = Math.ceil(boss.hpMax / 350);
    for (let i = 0; i < hits; i++) st = damageGuildBoss(st, 350, t);
    expect(st.hp).toBe(0);
    expect(st.defeated).toBe(true);
    expect(() => claimGuildBoss(st, null, t)).toThrow();
    expect(() => claimGuildBoss(createGuildBossState(t), membership, t)).toThrow();
    const c = claimGuildBoss(st, membership, t);
    expect(c.claimed).toBe(true);
    expect(() => claimGuildBoss(c, membership, t)).toThrow();
    const next = rollGuildBoss(c, t + 8 * 86_400_000);
    expect(next.weekKey).not.toBe(st.weekKey);
    expect(next.defeated).toBe(false);
  });
});
