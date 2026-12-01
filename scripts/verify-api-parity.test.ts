/**
 * Garde anti-dérive entre les fonctions Vercel (api/) et la logique
 * partagée (src/lib/). Les fonctions api/* sont autonomes (aucun import
 * relatif possible sur le runtime Vercel) : leur logique est dupliquée
 * depuis src/lib. Ce test rejoue les mêmes scénarios des deux côtés et
 * exige des réponses identiques.
 *
 * Exécution : `node --experimental-strip-types --test scripts/verify-api-parity.test.ts`
 */

import test from "node:test";
import assert from "node:assert/strict";

// --- Simulateur Vercel (style classique req/res) -----------------------------

interface Captured {
  status: number;
  body: unknown;
}

function makeRes(capture: Captured) {
  const res = {
    status(code: number) {
      capture.status = code;
      return res;
    },
    json(payload: unknown) {
      capture.body = payload;
    },
  };
  return res;
}

async function call(
  handler: (req: unknown, res: unknown) => Promise<void>,
  req: Record<string, unknown>
): Promise<Captured> {
  const captured: Captured = { status: 0, body: undefined };
  await handler(req, makeRes(captured));
  return captured;
}

// --- Parité tunnel de paiement ----------------------------------------------

test("checkout : session identique à src/lib (rng déterministe)", async () => {
  const api = (await import("../api/checkout.ts")).default;
  const core = await import("../src/lib/checkout-core.ts");
  const { VIP_PLAN } = await import("../src/lib/payments.ts");

  const body = { plan: "vip-monthly", successUrl: "/vip/merci", cancelUrl: "/vip" };

  // rng déterministe : la séquence pilote Math.random côté api et
  // l'option rng côté src/lib ; les deux doivent produire la même session.
  let seed = 42;
  const rng = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const originalRandom = Math.random;
  Math.random = rng;
  let captured: Captured;
  try {
    captured = await call(api, { method: "POST", body });
  } finally {
    Math.random = originalRandom;
  }

  let seed2 = 42;
  const rng2 = () => {
    seed2 = (seed2 * 1103515245 + 12345) % 2147483648;
    return seed2 / 2147483648;
  };
  const reference = core.buildSession(
    { plan: "vip-monthly", successUrl: "/vip/merci", cancelUrl: "/vip" },
    { demo: true, rng: rng2 }
  );

  assert.equal(captured.status, 200);
  const payload = captured.body as Record<string, unknown>;
  assert.equal(payload.sessionId, reference.sessionId);
  assert.equal(payload.url, reference.url);
  assert.equal(payload.plan, "vip-monthly");
  assert.equal(payload.amount, VIP_PLAN.price);
  assert.equal(payload.currency, VIP_PLAN.currency);
  assert.equal(payload.description, core.billingDescription());
  assert.equal(payload.demo, true);
});

test("checkout : mêmes rejets que validateCheckoutRequest", async () => {
  const api = (await import("../api/checkout.ts")).default;
  const core = await import("../src/lib/checkout-core.ts");

  const invalidBodies = [
    { plan: "vip-yearly", successUrl: "/ok", cancelUrl: "/ko" },
    { plan: "vip-monthly", successUrl: "javascript:alert(1)", cancelUrl: "/ko" },
    { plan: "vip-monthly", successUrl: "/ok", cancelUrl: "mailto:x" },
    "pas un objet",
  ];

  for (const body of invalidBodies) {
    const captured = await call(api, { method: "POST", body });
    const reference = core.validateCheckoutRequest(body);
    assert.equal(captured.status, reference.ok ? 200 : 400);
    if (!reference.ok) {
      assert.equal(
        (captured.body as Record<string, unknown>).error,
        reference.error,
        `message divergent pour ${JSON.stringify(body)}`
      );
    }
  }

  // Méthode non autorisée.
  const captured405 = await call(api, { method: "GET" });
  assert.equal(captured405.status, 405);
});

test("webhook : mêmes verdicts que validateWebhook + vipActionForEvent", async () => {
  const api = (await import("../api/webhook.ts")).default;
  const core = await import("../src/lib/checkout-core.ts");

  const payloads = [
    { sessionId: "cs_abc123", event: "subscription.created" },
    { sessionId: "cs_abc123", event: "subscription.renewed", at: 1234 },
    { sessionId: "cs_abc123", event: "subscription.canceled" },
    { sessionId: "xyz", event: "subscription.created" },
    { sessionId: "cs_abc123", event: "invoice.paid" },
    null,
  ];

  for (const body of payloads) {
    const captured = await call(api, { method: "POST", body });
    const reference = core.validateWebhook(body);
    assert.equal(captured.status, reference.ok ? 200 : 400, `statut divergent pour ${JSON.stringify(body)}`);
    if (reference.ok) {
      const expectedAction = core.vipActionForEvent(reference.payload.event);
      assert.deepEqual(captured.body, {
        ok: true,
        action: expectedAction,
        sessionId: reference.payload.sessionId,
      });
    } else {
      assert.equal((captured.body as Record<string, unknown>).error, reference.error);
    }
  }

  const captured405 = await call(api, { method: "PUT" });
  assert.equal(captured405.status, 405);
});

// --- Parité guildes -----------------------------------------------------------

test("guildes : classement et totaux identiques à src/lib", async () => {
  const api = (await import("../api/guilds.ts")).default;
  const lib = await import("../src/lib/guilds.ts");

  const captured = await call(api, { method: "GET", query: {} });
  assert.equal(captured.status, 200);
  const payload = captured.body as { guilds: Array<Record<string, unknown>> };

  const expected = lib
    .leaderboard(lib.SAMPLE_GUILDS)
    .map((g) => ({
      id: g.id,
      name: g.name,
      tag: g.tag,
      totalContribution: lib.guildTotalContribution(g),
    }));
  assert.deepEqual(payload.guilds, expected);
});

test("guildes : détail d'une guilde identique à SAMPLE_GUILDS", async () => {
  const api = (await import("../api/guilds.ts")).default;
  const lib = await import("../src/lib/guilds.ts");

  for (const guild of lib.SAMPLE_GUILDS) {
    const captured = await call(api, { method: "GET", query: { guild: guild.id } });
    assert.equal(captured.status, 200);
    const payload = captured.body as { guild: Record<string, unknown>; totalContribution: number };
    assert.deepEqual(payload.guild, { ...guild });
    assert.equal(payload.totalContribution, lib.guildTotalContribution(guild));
  }

  const unknown = await call(api, { method: "GET", query: { guild: "inexistante" } });
  assert.equal(unknown.status, 404);
});

test("guildes : join/contribute/leave cohérents avec la réconciliation src/lib", async () => {
  const api = (await import("../api/guilds.ts")).default;
  const lib = await import("../src/lib/guilds.ts");
  const server = await import("../src/lib/guilds-server.ts");

  // join : nouveau membre, contribution locale 130.
  const join = await call(api, {
    method: "POST",
    body: { action: "join", guildId: "feu-cendre", pseudo: "Benji", contribution: 130 },
  });
  assert.equal(join.status, 200);
  const joinBody = join.body as {
    membership: { guildId: string; contribution: number };
    pendingContribution: number;
  };
  const domain = lib.SAMPLE_GUILDS.find((g) => g.id === "feu-cendre")!;
  const reconciled = server.reconcileMembership(
    { guildId: "feu-cendre", contribution: 130, joinedAt: 0 },
    domain,
    server.serverContributionOf(domain, "Benji") ?? 0
  );
  assert.equal(joinBody.membership.contribution, reconciled.membership!.contribution);
  assert.equal(joinBody.pendingContribution, reconciled.pendingContribution);

  // contribute : 50 points sur la contribution courante du serveur.
  const contribute = await call(api, {
    method: "POST",
    body: { action: "contribute", guildId: "feu-cendre", pseudo: "Kaen", points: 50 },
  });
  assert.equal(contribute.status, 200);
  const current = server.serverContributionOf(domain, "Kaen") ?? 0;
  const updated = lib.addContribution({ guildId: "feu-cendre", contribution: current, joinedAt: 0 }, 50);
  assert.equal((contribute.body as { contribution: number }).contribution, updated.contribution);

  // leave et cas d'erreur.
  const leave = await call(api, {
    method: "POST",
    body: { action: "leave", guildId: "feu-cendre", pseudo: "Benji" },
  });
  assert.deepEqual(leave.body, { ok: true, action: "leave" });

  const missing = await call(api, { method: "POST", body: { action: "join" } });
  assert.equal(missing.status, 400);
  const unknownAction = await call(api, {
    method: "POST",
    body: { action: "usurper", guildId: "feu-cendre", pseudo: "Benji" },
  });
  assert.equal(unknownAction.status, 400);
  const method405 = await call(api, { method: "DELETE" });
  assert.equal(method405.status, 405);
});

// --- Parité classement global ---------------------------------------------------

test("leaderboard : fusion et rang identiques à mergeIntoLeaderboard", async () => {
  const api = (await import("../api/leaderboard.ts")).default;
  const lib = await import("../src/lib/leaderboard.ts");

  const cases = [
    { pseudo: "Benji", level: 5, power: 1500, guildTag: "FSC" },
    { pseudo: "Ombre", level: 41, power: 18400, guildTag: null }, // égalité parfaite -> tris secondaires
    { pseudo: "Zéphyr", level: 30, power: 11050, guildTag: "VNT" }, // égalité de puissance -> niveau puis alphabétique
  ];

  for (const c of cases) {
    const captured = await call(api, { method: "GET", query: c });
    assert.equal(captured.status, 200);
    const payload = captured.body as {
      entries: Array<{ pseudo: string; level: number; power: number; guildTag: string | null }>;
      selfRank: number;
    };
    const reference = lib.mergeIntoLeaderboard(lib.SAMPLE_LEADERBOARD, {
      pseudo: c.pseudo,
      level: c.level,
      power: c.power,
      guildTag: c.guildTag || null,
    });
    assert.deepEqual(payload.entries, reference.entries.map((e) => ({
      pseudo: e.pseudo,
      level: e.level,
      power: e.power,
      guildTag: e.guildTag,
    })));
    assert.equal(payload.selfRank, reference.selfRank, `rang divergent pour ${c.pseudo}`);
  }

  // Sans paramètres joueur : les rivaux embarqués, dans l'ordre.
  const plain = await call(api, { method: "GET", query: {} });
  assert.equal(plain.status, 200);
  const plainBody = plain.body as { entries: unknown[] };
  assert.equal(plainBody.entries.length, lib.SAMPLE_LEADERBOARD.length);

  const method405 = await call(api, { method: "POST" });
  assert.equal(method405.status, 405);
});
