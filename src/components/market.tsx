/**
 * Échoppe du village : achat et vente d'armes et d'artefacts.
 */

import type { UseGameProgress } from "../hooks/use-game-progress.ts";
import { EQUIPMENT, MAX_ITEM_LEVEL, SET_BONUSES, SLOTS, SLOT_INFO, setProgress } from "../lib/rpg.ts";
import { dismantleFragments, enhanceCost, sellPrice, shopStock } from "../lib/market.ts";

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
  const levels = save.equipment.levels;
  const sets = setProgress(equipped);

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
                      {item.slot} · {item.rarity}
                      {item.set ? ` · ${SET_BONUSES[item.set]?.label ?? item.set}` : ""} ·{" "}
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
                    <p className="mt-1 text-sm font-medium">
                      {item.name}
                      {(levels[item.id] ?? 0) > 0 && (
                        <span className="ml-1 rounded bg-amber-500/20 px-1 text-[10px] font-bold text-amber-300">
                          +{levels[item.id]}
                        </span>
                      )}
                    </p>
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

        {sets.length > 0 && (
          <div className="mt-4 rounded-xl bg-slate-800/50 p-3">
            <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Ensembles équipés
            </h4>
            <ul className="mt-2 space-y-1 text-xs">
              {sets.map((sp) => (
                <li key={sp.setId} className="flex items-center justify-between gap-2">
                  <span className={sp.active ? "font-medium text-amber-300" : "text-slate-300"}>
                    {sp.label} · {sp.pieces}/{sp.total} pièce(s)
                  </span>
                  <span className={sp.active ? "font-medium text-emerald-400" : "text-slate-500"}>
                    {sp.active
                      ? "ACTIF"
                      : Object.entries(sp.bonuses).map(([k, v]) => `${k} +${v}`).join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <h3 className="mt-5 text-sm font-medium text-slate-200">Inventaire</h3>
        <ul className="mt-2 space-y-2">
          {ownedItems.map((item) => {
            const isEquipped = Object.values(equipped).includes(item.id);
            const lvl = levels[item.id] ?? 0;
            const maxed = lvl >= MAX_ITEM_LEVEL;
            const cost = enhanceCost(lvl, item.rarity);
            return (
              <li key={item.id} className={"rounded-xl p-3 ring-1 " + RARITY_STYLES[item.rarity]}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">
                      {item.name}
                      {lvl > 0 && (
                        <span className="ml-1 rounded bg-amber-500/20 px-1 text-[10px] font-bold text-amber-300">
                          +{lvl}
                        </span>
                      )}
                      {isEquipped && (
                        <span className="ml-2 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-400">
                          équipé
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs opacity-80">
                      {item.slot}
                      {item.set ? ` · ${SET_BONUSES[item.set]?.label ?? item.set}` : ""}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    {!isEquipped && (
                      <button
                        onClick={() => actions.equipEquipment(item.id)}
                        className="rounded-lg bg-slate-700 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-600 transition-colors"
                      >
                        Équiper
                      </button>
                    )}
                    <button
                      onClick={() => {
                        if (!actions.enhanceEquipment(item.id)) {
                          window.alert(
                            maxed
                              ? "Niveau d'amélioration maximum atteint."
                              : `Amélioration impossible : ${formatNumber(cost)} ryō requis.`
                          );
                        }
                      }}
                      disabled={maxed}
                      title="+10 % de bonus de l'article par niveau"
                      className="rounded-lg bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                    >
                      {maxed ? "Niveau max" : `Améliorer (${formatNumber(cost)} ryō)`}
                    </button>
                    {!isEquipped && (
                      <button
                        onClick={() => actions.sellEquipment(item.id)}
                        className="rounded-lg bg-rose-600/80 px-2.5 py-1 text-[11px] font-medium hover:bg-rose-500 transition-colors"
                      >
                        Vendre {formatNumber(sellPrice(item))}
                      </button>
                    )}
                    {!isEquipped && (
                      <button
                        onClick={() => {
                          const gained = actions.dismantleEquipment(item.id);
                          if (gained !== null) {
                            window.alert(
                              `« ${item.name} » démantelé : +${gained} fragments d'invocation (évolution, éveil, talents).`
                            );
                          }
                        }}
                        title="Convertir l'article en fragments d'invocation"
                        className="rounded-lg bg-indigo-600/80 px-2.5 py-1 text-[11px] font-medium hover:bg-indigo-500 transition-colors"
                      >
                        Démanteler (+{dismantleFragments(item, lvl)} frag.)
                      </button>
                    )}
                  </div>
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
