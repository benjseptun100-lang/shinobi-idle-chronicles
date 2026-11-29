/**
 * Échoppe du village : achat et vente d'armes et d'artefacts.
 */

import type { UseGameProgress } from "../hooks/use-game-progress.ts";
import { EQUIPMENT, SLOTS, SLOT_INFO } from "../lib/rpg.ts";
import { sellPrice, shopStock } from "../lib/market.ts";

type Rarity = "commun" | "rare" | "epique";

const RARITY_STYLES: Record<Rarity, string> = {
  commun: "bg-slate-700/30 ring-slate-600/60 text-slate-300",
  rare: "bg-sky-500/10 ring-sky-500/40 text-sky-200",
  epique: "bg-amber-500/10 ring-amber-500/40 text-amber-200",
};

function formatNumber(n: number): string {
  return n.toLocaleString("fr-FR");
}

export default function Market({ game }: { game: UseGameProgress }) {
  const { save, actions } = game;
  const owned = save.equipment.owned;
  const equipped = save.equipment.equipped;

  const ownedItems = EQUIPMENT.filter((e) => owned.includes(e.id));
  const stock = shopStock();

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* Achat */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Échoppe de Denbeï</h2>
          <span className="text-sm text-amber-300">{formatNumber(save.player.ryo)} ryō</span>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Armes, artefacts, tenues et talismans à vendre. Un article acheté s'équipe
          automatiquement si son emplacement est libre.
        </p>
        <ul className="mt-3 space-y-2">
          {stock.map((item) => {
            const isOwned = owned.includes(item.id);
            const canBuy = !isOwned && save.player.ryo >= item.price;
            return (
              <li key={item.id} className={"rounded-xl p-3 ring-1 " + RARITY_STYLES[item.rarity]}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{item.name}</p>
                    <p className="mt-0.5 text-xs opacity-80">
                      {item.slot} · {item.rarity} ·{" "}
                      {Object.entries(item.bonuses)
                        .map(([k, v]) => `${k} +${v}`)
                        .join(" · ")}
                    </p>
                  </div>
                  <span className="whitespace-nowrap text-sm font-medium text-amber-300">
                    {formatNumber(item.price)} ryō
                  </span>
                </div>
                <button
                  onClick={() => {
                    if (!actions.buyEquipment(item.id)) {
                      window.alert("Achat impossible : vérifiez vos ryō ou votre collection.");
                    }
                  }}
                  disabled={!canBuy}
                  className={
                    "mt-2 w-full rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors " +
                    (isOwned
                      ? "bg-slate-800 text-slate-500"
                      : canBuy
                        ? "bg-amber-500 text-slate-950 hover:bg-amber-400"
                        : "bg-slate-800 text-slate-500 cursor-not-allowed")
                  }
                >
                  {isOwned ? "Possédé" : canBuy ? "Acheter" : "Ryō insuffisants"}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Inventaire et vente */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
        <h2 className="text-lg font-semibold">Votre équipement</h2>
        <p className="mt-1 text-xs text-slate-400">
          Les articles équipés donnent leurs bonus aux statistiques. La vente restitue 50 % du prix d'achat.
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SLOTS.map((slot) => {
            const id = equipped[slot];
            const item = id ? EQUIPMENT.find((e) => e.id === id) : null;
            return (
              <div key={slot} className="rounded-xl bg-slate-800/50 p-3 text-center">
                <p className="text-[11px] uppercase tracking-wide text-slate-500">
                  <span className="mr-1 text-sm" aria-hidden="true">{SLOT_INFO[slot].glyph}</span>
                  {SLOT_INFO[slot].label}
                </p>
                {item ? (
                  <>
                    <p className="mt-1 text-sm font-medium">{item.name}</p>
                    <button
                      onClick={() => actions.unequipEquipment(slot)}
                      className="mt-2 w-full rounded-lg bg-slate-700 px-2 py-1 text-[11px] hover:bg-slate-600 transition-colors"
                    >
                      Déséquiper
                    </button>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-slate-500">Vide</p>
                )}
              </div>
            );
          })}
        </div>

        <h3 className="mt-5 text-sm font-medium text-slate-200">Inventaire</h3>
        <ul className="mt-2 space-y-2">
          {ownedItems.map((item) => {
            const isEquipped = Object.values(equipped).includes(item.id);
            return (
              <li key={item.id} className={"rounded-xl p-3 ring-1 " + RARITY_STYLES[item.rarity]}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">
                      {item.name}
                      {isEquipped && (
                        <span className="ml-2 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-400">
                          équipé
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs opacity-80">{item.slot}</p>
                  </div>
                  {!isEquipped && (
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => actions.equipEquipment(item.id)}
                        className="rounded-lg bg-slate-700 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-600 transition-colors"
                      >
                        Équiper
                      </button>
                      <button
                        onClick={() => actions.sellEquipment(item.id)}
                        className="rounded-lg bg-rose-600/80 px-2.5 py-1 text-[11px] font-medium hover:bg-rose-500 transition-colors"
                      >
                        Vendre {formatNumber(sellPrice(item))}
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
          {ownedItems.length === 0 && (
            <li className="rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-500">
              Aucun article : achetez votre première arme chez Denbeï, ou terminez les quêtes qui en offrent.
            </li>
          )}
        </ul>
      </section>
    </div>
  );
}
