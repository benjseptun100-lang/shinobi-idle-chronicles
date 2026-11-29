import { describe, expect, it } from "vitest";
import {
  billingDescription,
  buildSession,
  validateCheckoutRequest,
  validateWebhook,
  vipActionForEvent,
} from "../lib/checkout-core.ts";
import { VIP_PLAN } from "../lib/payments.ts";

const GOOD_REQUEST = { plan: "vip-monthly", successUrl: "/?vip=success", cancelUrl: "/?vip=cancel" };

describe("tunnel VIP : requêtes de session", () => {
  it("accepte une requête valide", () => {
    const r = validateCheckoutRequest(GOOD_REQUEST);
    expect(r.ok).toBe(true);
  });

  it("refuse une offre inconnue ou des URLs invalides", () => {
    expect(validateCheckoutRequest({ ...GOOD_REQUEST, plan: "premium" }).ok).toBe(false);
    expect(
      validateCheckoutRequest({ ...GOOD_REQUEST, successUrl: "javascript:alert(1)" }).ok
    ).toBe(false);
    expect(validateCheckoutRequest(null).ok).toBe(false);
  });

  it("construit une session déterministe en mode démo", () => {
    const r = validateCheckoutRequest(GOOD_REQUEST);
    if (!r.ok) throw new Error("requête rejetée");
    const s = buildSession(r.request, { demo: true, rng: () => 0 });
    expect(s.sessionId).toBe("cs_" + "0".repeat(24));
    expect(s.url).toContain("/?vip=success");
    expect(s.url).toContain("session=");
  });

  it("libelle la facturation au prix VIP exact", () => {
    expect(billingDescription()).toContain("6,99 €/mois");
    expect(billingDescription()).toContain(VIP_PLAN.description);
  });
});

describe("tunnel VIP : webhook", () => {
  it("valide un payload conforme et rejette les autres", () => {
    const ok = validateWebhook({ sessionId: "cs_abc", event: "subscription.created" });
    expect(ok.ok).toBe(true);
    expect(validateWebhook({ sessionId: "cs_abc", event: "refund" }).ok).toBe(false);
    expect(validateWebhook({ sessionId: "xyz", event: "subscription.created" }).ok).toBe(false);
    expect(validateWebhook(null).ok).toBe(false);
  });

  it("traduit les événements en actions VIP", () => {
    expect(vipActionForEvent("subscription.created")).toBe("activate");
    expect(vipActionForEvent("subscription.renewed")).toBe("activate");
    expect(vipActionForEvent("subscription.canceled")).toBe("cancel");
  });
});
