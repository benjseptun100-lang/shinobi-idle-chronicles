/**
 * Test fumée des fonctions Vercel : exécution directe des handlers au
 * style classique (req, res) avec des requêtes simulées. Aucune
 * dépendance externe.
 */

import checkout from "../api/checkout.ts";
import webhook from "../api/webhook.ts";
import guilds from "../api/guilds.ts";
import leaderboard from "../api/leaderboard.ts";

/** Requête simulée au shape VercelRequest. */
function makeReq(method: string, url: string, body?: unknown) {
  const u = new URL(url, "http://localhost");
  const query: Record<string, string> = {};
  u.searchParams.forEach((v, k) => {
    query[k] = v;
  });
  return { method, url: u.pathname, query, body };
}

/** Réponse simulée au shape VercelResponse (status chainable + json). */
function makeRes() {
  const out = { status: 0 as number, body: undefined as unknown };
  const res = {
    status(code: number) {
      out.status = code;
      return res;
    },
    json(payload: unknown) {
      out.body = payload;
    },
  };
  return { res, out };
}

async function call(fn: (req: unknown, res: unknown) => Promise<void>, req: unknown) {
  const { res, out } = makeRes();
  await fn(req, res);
  return out as { status: number; body: Record<string, unknown> };
}

// --- checkout ---------------------------------------------------------------
const co405 = await call(checkout, makeReq("GET", "/api/checkout"));
console.log("checkout GET ->", co405.status, co405.status === 405 ? "OK" : "ÉCHEC");

const coBad = await call(checkout, makeReq("POST", "/api/checkout", "pas-json"));
console.log("checkout POST corps invalide ->", coBad.status, coBad.status === 400 ? "OK" : "ÉCHEC");

const co = await call(checkout, makeReq("POST", "/api/checkout", {
  plan: "vip-monthly",
  successUrl: "/?vip=success",
  cancelUrl: "/?vip=cancel",
}));
console.log("checkout POST valide ->", co.status, co.body.sessionId ? "OK" : "ÉCHEC", JSON.stringify(co.body));

// --- webhook ----------------------------------------------------------------
const wh405 = await call(webhook, makeReq("GET", "/api/webhook"));
console.log("webhook GET ->", wh405.status, wh405.status === 405 ? "OK" : "ÉCHEC");

const wh = await call(webhook, makeReq("POST", "/api/webhook", {
  sessionId: co.body.sessionId,
  event: "subscription.created",
}));
console.log("webhook POST valide ->", wh.status, wh.body.ok ? "OK" : "ÉCHEC", JSON.stringify(wh.body));

// --- guilds -------------------------------------------------------------------
const g1 = await call(guilds, makeReq("GET", "/api/guilds"));
console.log("guilds GET toutes ->", g1.status, Array.isArray(g1.body.guilds) ? "OK" : "ÉCHEC", g1.body.guilds.length + " guildes");

const firstGuild = (g1.body.guilds as Array<{ id: string }>)[0]?.id ?? "x";
const g2 = await call(guilds, makeReq("GET", "/api/guilds?guild=" + firstGuild));
console.log("guilds GET une ->", g2.status, g2.body.guild ? "OK" : "ÉCHEC");

const g3 = await call(guilds, makeReq("POST", "/api/guilds", {
  action: "join",
  guildId: firstGuild,
  pseudo: "Benji",
  contribution: 10,
}));
console.log("guilds POST join ->", g3.status, g3.body.ok ? "OK" : "ÉCHEC", JSON.stringify(g3.body));

// --- leaderboard ---------------------------------------------------------------
const lb405 = await call(leaderboard, makeReq("POST", "/api/leaderboard"));
console.log("leaderboard POST ->", lb405.status, lb405.status === 405 ? "OK" : "ÉCHEC");

const lb = await call(leaderboard, makeReq("GET", "/api/leaderboard?pseudo=Benji&power=1500&level=5"));
console.log("leaderboard GET ->", lb.status, Array.isArray(lb.body.entries) ? "OK" : "ÉCHEC", "selfRank=" + lb.body.selfRank);
