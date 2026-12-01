/**
 * Test fumée des fonctions Vercel : exécution directe des handlers
 * avec des requêtes web réelles. Aucune dépendance externe.
 */

import checkout from "../api/checkout.ts";
import webhook from "../api/webhook.ts";
import guilds from "../api/guilds.ts";
import leaderboard from "../api/leaderboard.ts";

const json = async (res: Response) => ({ status: res.status, body: await res.json() });

// --- checkout ---------------------------------------------------------------
const co405 = await checkout(new Request("http://localhost/api/checkout", { method: "GET" }));
console.log("checkout GET ->", co405.status, co405.status === 405 ? "OK" : "ÉCHEC");

const coBad = await checkout(new Request("http://localhost/api/checkout", { method: "POST", body: "pas-json" }));
console.log("checkout POST corps invalide ->", coBad.status, coBad.status === 400 ? "OK" : "ÉCHEC");

const co = await json(await checkout(new Request("http://localhost/api/checkout", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ plan: "vip-monthly", successUrl: "/?vip=success", cancelUrl: "/?vip=cancel" }),
})));
console.log("checkout POST valide ->", co.status, co.body.sessionId ? "OK" : "ÉCHEC", JSON.stringify(co.body));

// --- webhook ----------------------------------------------------------------
const wh405 = await webhook(new Request("http://localhost/api/webhook", { method: "GET" }));
console.log("webhook GET ->", wh405.status, wh405.status === 405 ? "OK" : "ÉCHEC");

const wh = await json(await webhook(new Request("http://localhost/api/webhook", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ sessionId: co.body.sessionId, event: "subscription.created" }),
})));
console.log("webhook POST valide ->", wh.status, wh.body.ok ? "OK" : "ÉCHEC", JSON.stringify(wh.body));

// --- guilds -------------------------------------------------------------------
const g1 = await json(await guilds(new Request("http://localhost/api/guilds")));
console.log("guilds GET toutes ->", g1.status, Array.isArray(g1.body.guilds) ? "OK" : "ÉCHEC", g1.body.guilds.length + " guildes");

const g2 = await json(await guilds(new Request("http://localhost/api/guilds?guild=" + (g1.body.guilds[0]?.id ?? "x"))));
console.log("guilds GET une ->", g2.status, g2.body.guild ? "OK" : "ÉCHEC");

const g3 = await json(await guilds(new Request("http://localhost/api/guilds", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ action: "join", guildId: g1.body.guilds[0].id, pseudo: "Benji", contribution: 10 }),
})));
console.log("guilds POST join ->", g3.status, g3.body.ok ? "OK" : "ÉCHEC", JSON.stringify(g3.body));

// --- leaderboard ---------------------------------------------------------------
const lb405 = await leaderboard(new Request("http://localhost/api/leaderboard", { method: "POST" }));
console.log("leaderboard POST ->", lb405.status, lb405.status === 405 ? "OK" : "ÉCHEC");

const lb = await json(await leaderboard(new Request("http://localhost/api/leaderboard?pseudo=Benji&power=1500&level=5")));
console.log("leaderboard GET ->", lb.status, Array.isArray(lb.body.entries) ? "OK" : "ÉCHEC", "selfRank=" + lb.body.selfRank);
