/**
 * Journal de bord de campagne : chronique automatique des exploits du joueur
 * (victoires marquantes, éveils du Kage, événements vécus), plafonnée aux
 * dernières entrées et persistée dans la sauvegarde. Module pur et testable.
 */

/** Nombre d'entrées conservées au maximum. */
export const CHRONICLE_CAP = 30;

export type ChronicleKind = "victoire" | "eveil" | "evenement" | "convergence";

export interface ChronicleEntry {
  /** Instant de l'exploit (ms). */
  at: number;
  kind: ChronicleKind;
  /** Récit court de l'exploit. */
  text: string;
}

export type Chronicle = ChronicleEntry[];

export function createChronicle(): Chronicle {
  return [];
}

/** Ajoute une entrée en tête de chronique et plafonne la liste. */
export function pushChronicle(list: Chronicle, entry: ChronicleEntry, cap: number = CHRONICLE_CAP): Chronicle {
  return [entry, ...list].slice(0, cap);
}

/** Normalise une chronique brute : entrées valides uniquement, plafonnées. */
export function normalizeChronicle(raw: unknown): Chronicle {
  if (!Array.isArray(raw)) return [];
  const out: Chronicle = [];
  for (const item of raw) {
    if (typeof item !== "object" || item === null) continue;
    const e = item as Record<string, unknown>;
    const at = typeof e.at === "number" && Number.isFinite(e.at) && e.at > 0 ? Math.floor(e.at) : null;
    const text = typeof e.text === "string" && e.text.length > 0 ? e.text.slice(0, 120) : null;
    const kind = e.kind;
    if (at === null || text === null) continue;
    if (
      kind !== "victoire" &&
      kind !== "eveil" &&
      kind !== "evenement" &&
      kind !== "convergence"
    ) {
      continue;
    }
    out.push({ at, kind, text });
    if (out.length >= CHRONICLE_CAP) break;
  }
  return out;
}

/** Habillage des catégories d'entrées pour l'affichage. */
export const CHRONICLE_KIND_INFO: Record<ChronicleKind, { icon: string; label: string; color: string }> = {
  victoire: { icon: "⚔️", label: "Victoire", color: "#34d399" },
  eveil: { icon: "🌀", label: "Éveil du Kage", color: "#fbbf24" },
  evenement: { icon: "🏮", label: "Événement", color: "#38bdf8" },
  convergence: { icon: "🌑", label: "Convergence", color: "#c084fc" },
};
