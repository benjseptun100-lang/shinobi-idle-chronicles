import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import RpgWorld from "../components/rpg-world.tsx";
import NinjaHub from "../components/ninja-hub.tsx";
import Market from "../components/market.tsx";
import CombatArena from "../components/combat-arena.tsx";
import LeaderboardPanel from "../components/leaderboard-panel.tsx";
import { useGameProgress } from "../hooks/use-game-progress.ts";
import {
  createVipCheckout,
  isVipActive,
  VIP_PLAN,
  type CheckoutConfig,
} from "../lib/payments.ts";

function GamePage() {
  const game = useGameProgress();
  const [tab, setTab] = useState<
    "village" | "missions" | "hub" | "echoppe" | "classement" | "vip"
  >("village");
  const [vipBusy, setVipBusy] = useState(false);
  const [vipError, setVipError] = useState<string | null>(null);
  const vip = isVipActive(game.save.vip);

  // Retour du tunnel de paiement : activation côté client après confirmation
  // serveur (en production, le webhook /api/webhook fait foi ; ici le retour
  // de session démo active l'abonnement localement).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("vip") === "success" && !vip) {
      game.actions.setVip(true);
    }
    if (params.get("vip")) {
      window.history.replaceState({}, "", "/");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startCheckout = async () => {
    setVipBusy(true);
    setVipError(null);
    try {
      const config: CheckoutConfig = {
        endpoint: "/api/checkout",
        successUrl: "/?vip=success",
        cancelUrl: "/?vip=cancel",
      };
      const session = await createVipCheckout(config);
      window.location.assign(session.url);
    } catch (e) {
      setVipError(
        e instanceof Error
          ? e.message
          : "Le tunnel de paiement est momentanément indisponible."
      );
      setVipBusy(false);
    }
  };

  return (
    <div>
      {game.idleReport && (game.idleReport.exp > 0 || game.idleReport.ryo > 0) && (
        <div className="sheen mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm animate-fade-in">
          Bienvenue, {game.save.player.pseudo}. Pendant votre absence, vous avez gagné{" "}
          <span className="font-semibold text-amber-300">{game.idleReport.exp} exp</span> et{" "}
          <span className="font-semibold text-amber-300">{game.idleReport.ryo} ryō</span>.
        </div>
      )}

      <nav className="sticky top-[57px] z-10 -mx-4 mb-4 overflow-x-auto bg-slate-950/70 px-4 py-2 backdrop-blur">
        <div className="mx-auto flex w-fit max-w-5xl gap-2">
          {(
            [
              ["village", "Village", "🏘️"],
              ["missions", "Missions", "⚔️"],
              ["hub", "Hub Ninja", "🥷"],
              ["echoppe", "Échoppe", "🏪"],
              ["classement", "Classement", "🏆"],
              ["vip", "VIP", "👑"],
            ] as const
          ).map(([id, label, icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={
                "whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-all " +
                (tab === id
                  ? "bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-lg shadow-amber-500/25"
                  : "bg-slate-800/80 text-slate-300 ring-1 ring-slate-700/60 hover:bg-slate-700")
              }
            >
              <span className="mr-1.5" aria-hidden="true">{icon}</span>
              {label}
            {id === "vip" && vip && (
              <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-emerald-400 align-middle" title="VIP actif" />
            )}
            </button>
          ))}
        </div>
      </nav>

      {tab === "village" && <RpgWorld game={game} />}
      {tab === "missions" && <CombatArena game={game} />}
      {tab === "hub" && <NinjaHub game={game} />}
      {tab === "echoppe" && <Market game={game} />}
      {tab === "classement" && <LeaderboardPanel game={game} />}
      {tab === "vip" && (
        <section className="sheen overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/15 via-slate-900/80 to-fuchsia-500/10 p-6">
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <span aria-hidden="true">👑</span> Passe Shinobi VIP
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            {VIP_PLAN.label} :{" "}
            <span className="text-lg font-bold text-amber-300">
              {VIP_PLAN.price.toFixed(2).replace(".", ",")} €
            </span>
            /{VIP_PLAN.interval === "month" ? "mois" : VIP_PLAN.interval}.
          </p>
          <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
            <li className="rounded-lg bg-slate-900/70 p-3 ring-1 ring-slate-800">🎁 Coffre VIP mensuel : 1 000 pièces de marché (crédités en ryō).</li>
            <li className="rounded-lg bg-slate-900/70 p-3 ring-1 ring-slate-800">🪞 Miroir des Anciens : invocation quotidienne bonus.</li>
            <li className="rounded-lg bg-slate-900/70 p-3 ring-1 ring-slate-800">✨ Badge VIP sur votre profil et dans votre guilde.</li>
            <li className="rounded-lg bg-slate-900/70 p-3 ring-1 ring-slate-800">🌙 +10 % de gains hors-ligne.</li>
          </ul>
          {vip && (
            <button
              onClick={() => {
                if (!game.actions.openChest()) {
                  window.alert("Le coffre VIP du mois a déjà été ouvert.");
                }
              }}
              className="mt-6 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold hover:bg-emerald-500 transition-colors"
            >
              Ouvrir le coffre du mois
            </button>
          )}
          <button
            onClick={vip ? () => game.actions.setVip(false) : startCheckout}
            disabled={vipBusy}
            className={
              "mt-6 ml-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors " +
              (vip
                ? "bg-slate-700 text-slate-300 hover:bg-slate-600"
                : "bg-amber-500 text-slate-950 hover:bg-amber-400") +
              (vipBusy ? " opacity-60" : "")
            }
          >
            {vipBusy ? "Redirection…" : vip ? "Annuler mon abonnement" : "S'abonner"}
          </button>
          {vipError && (
            <p className="mt-3 text-sm text-rose-400 animate-fade-in">{vipError}</p>
          )}
          {vip && (
            <p className="mt-3 text-xs text-slate-500">
              Abonnement actif. En mode démo, l'annulation est immédiate ; en production, elle suit la confirmation du prestataire (webhook `/api/webhook`).
            </p>
          )}
        </section>
      )}
    </div>
  );
}

export const Route = createFileRoute("/")({
  component: GamePage,
});
