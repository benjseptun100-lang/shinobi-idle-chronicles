import { describe, expect, it } from "vitest";
import {
  CODEX_MILESTONES,
  claimCodex,
  codexStatus,
  createCodexState,
  type CodexContext,
} from "../lib/codex.ts";
import { NINJAS } from "../lib/game.ts";

describe("codex", () => {
  const all = NINJAS.map((n) => n.id);
  const ssrIds = NINJAS.filter((n) => n.rarity === "SSR").map((n) => n.id);

  it("évalue les paliers et réclame une seule fois", () => {
    let state = createCodexState();
    const empty: CodexContext = { ownedIds: [], grades: {} };
    expect(codexStatus(empty, state).every((s) => !s.met)).toBe(true);
    expect(() => claimCodex(state, empty, "c-4")).toThrow();
    expect(() => claimCodex(state, empty, "inconnu")).toThrow();

    const ctx4: CodexContext = { ownedIds: all.slice(0, 4), grades: {} };
    expect(codexStatus(ctx4, state).find((s) => s.milestone.id === "c-4")!.met).toBe(true);
    expect(() => claimCodex(state, ctx4, "c-16")).toThrow();
    state = claimCodex(state, ctx4, "c-4");
    expect(state.claimed).toContain("c-4");
    expect(() => claimCodex(state, ctx4, "c-4")).toThrow();
  });

  it("distingue SSR et grades 5★", () => {
    const state = createCodexState();
    const ctxSsr: CodexContext = { ownedIds: ssrIds, grades: {} };
    const stSsr = codexStatus(ctxSsr, state);
    expect(stSsr.find((s) => s.milestone.id === "c-ssr-all")!.met).toBe(true);
    const s8 = stSsr.find((s) => s.milestone.id === "c-8")!;
    expect(s8.met).toBe(false);
    expect(s8.current).toBe(7);
    expect(s8.target).toBe(8);

    const ctxAll: CodexContext = {
      ownedIds: all,
      grades: Object.fromEntries([
        ...all.slice(0, 5).map((id) => [id, 5] as const),
        ...all.slice(5).map((id) => [id, 3] as const),
      ]),
    };
    const st = codexStatus(ctxAll, state);
    expect(st.find((s) => s.milestone.id === "c-16")!.met).toBe(true);
    expect(st.find((s) => s.milestone.id === "c-g5-5")!.met).toBe(true);
    expect(CODEX_MILESTONES).toHaveLength(7);
  });
});
