/**
 * Portrait SVG de ninja : illustration vectorielle par élément (motif
 * élémentaire, étoiles, lueur), cadrée dans un conteneur à ratio fixe
 * (aucune déformation grâce à `preserveAspectRatio="xMidYMid slice"`),
 * anneau de rareté.
 */

import type { Ninja } from "../lib/game.ts";

const ELEMENT_STYLE: Record<
  string,
  { kanji: string; from: string; to: string; accent: string }
> = {
  feu: { kanji: "火", from: "#7f1d1d", to: "#dc2626", accent: "#fca5a5" },
  eau: { kanji: "水", from: "#0c4a6e", to: "#0284c7", accent: "#bae6fd" },
  terre: { kanji: "土", from: "#78350f", to: "#b45309", accent: "#fcd34d" },
  foudre: { kanji: "雷", from: "#713f12", to: "#ca8a04", accent: "#fef08a" },
  vent: { kanji: "風", from: "#134e4a", to: "#0d9488", accent: "#99f6e4" },
};

const RARITY_RING: Record<string, string> = {
  SSR: "#fbbf24",
  SR: "#38bdf8",
  fragment: "#64748b",
};

/** Motif élémentaire dessiné en arrière-plan (formes centrées sur 50,62). */
function ElementMotif({ element, accent }: { element: string; accent: string }) {
  switch (element) {
    case "feu":
      return (
        <path
          d="M50 30 C58 42 66 48 66 60 C66 72 58 80 50 80 C42 80 34 72 34 60 C34 52 38 48 42 44 C42 52 46 54 47 54 C45 46 47 38 50 30 Z"
          fill={accent}
          fillOpacity="0.28"
        />
      );
    case "eau":
      return (
        <g fill="none" stroke={accent} strokeWidth="4" strokeLinecap="round" strokeOpacity="0.3">
          <path d="M26 58 C34 50 42 66 50 58 C58 50 66 66 74 58" />
          <path d="M26 70 C34 62 42 78 50 70 C58 62 66 78 74 70" />
          <path d="M26 82 C34 74 42 90 50 82 C58 74 66 90 74 82" />
        </g>
      );
    case "terre":
      return (
        <g fill={accent} fillOpacity="0.28">
          <path d="M50 34 L72 84 L28 84 Z" />
          <path d="M50 34 L58 50 L42 50 Z" fill="#ffffff" fillOpacity="0.35" />
        </g>
      );
    case "foudre":
      return (
        <path
          d="M54 28 L38 62 L50 62 L44 88 L64 54 L52 54 Z"
          fill={accent}
          fillOpacity="0.32"
        />
      );
    default:
      return (
        <g fill="none" stroke={accent} strokeWidth="4" strokeLinecap="round" strokeOpacity="0.3">
          <path d="M30 66 C36 50 64 50 70 62 C74 72 62 80 52 76 C44 72 46 62 54 62" />
          <path d="M28 78 C40 70 60 86 74 76" />
        </g>
      );
  }
}

export default function NinjaPortrait({
  ninja,
  className = "",
  frameClassName = "",
}: {
  ninja: Ninja;
  /** Classes du conteneur (le cadrage) ; ratio libre mais fixe. */
  className?: string;
  /** Classes de l'anneau de rareté. */
  frameClassName?: string;
}) {
  const style = ELEMENT_STYLE[ninja.element] ?? ELEMENT_STYLE.vent;
  const gid = `grad-${ninja.id}`;
  return (
    <div
      className={
        "relative overflow-hidden rounded-lg ring-2 " + frameClassName + " " + className
      }
      style={{ boxShadow: `0 0 14px ${style.accent}33` }}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 100 120"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
      >
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={style.to} />
            <stop offset="1" stopColor={style.from} />
          </linearGradient>
          <radialGradient id={`${gid}-glow`} cx="0.5" cy="0.28" r="0.75">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
            <stop offset="1" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${gid}-shine`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
            <stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Fond élémentaire */}
        <rect width="100" height="120" fill={`url(#${gid})`} />
        <rect width="100" height="120" fill={`url(#${gid}-glow)`} />

        {/* Étoiles scintillantes */}
        <circle cx="18" cy="18" r="1.2" fill="#ffffff" className="animate-twinkle" />
        <circle cx="82" cy="14" r="1" fill="#ffffff" className="animate-twinkle" style={{ animationDelay: "0.9s" }} />
        <circle cx="66" cy="30" r="0.9" fill="#ffffff" className="animate-twinkle" style={{ animationDelay: "1.7s" }} />
        <circle cx="30" cy="34" r="0.8" fill="#ffffff" className="animate-twinkle" style={{ animationDelay: "2.2s" }} />

        {/* Motif élémentaire derrière le personnage */}
        <ElementMotif element={ninja.element} accent={style.accent} />

        {/* Ensō d'élavé derrière le personnage */}
        <circle
          cx="50"
          cy="62"
          r="32"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.16"
          strokeWidth="3"
        />

        {/* Ombre au sol */}
        <ellipse cx="50" cy="106" rx="26" ry="5" fill="#000000" fillOpacity="0.35" />

        {/* Silhouette du shinobi */}
        <path
          d="M50 30 C38 30 32 40 32 52 C32 62 36 68 38 74 L62 74 C64 68 68 62 68 52 C68 40 62 30 50 30 Z"
          fill="#0f172a"
          fillOpacity="0.92"
        />
        {/* Contour lumineux (rim light) */}
        <path
          d="M50 30 C38 30 32 40 32 52 C32 60 35 66 38 71"
          fill="none"
          stroke={style.accent}
          strokeOpacity="0.5"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        {/* Bandeau frontal et traîne flottante */}
        <rect x="30" y="44" width="40" height="8" rx="2" fill={style.accent} fillOpacity="0.9" />
        <path d="M70 46 L88 38 L84 52 Z" fill={style.accent} fillOpacity="0.75" />
        <path d="M70 50 L86 52 L78 58 Z" fill={style.accent} fillOpacity="0.45" />
        {/* Yeux */}
        <rect x="40" y="47" width="7" height="3.5" rx="1.5" fill="#0f172a" />
        <rect x="53" y="47" width="7" height="3.5" rx="1.5" fill="#0f172a" />
        {/* Épaules / kimono avec col en V */}
        <path d="M24 100 C28 80 40 74 50 74 C60 74 72 80 76 100 L76 120 L24 120 Z" fill="#0f172a" fillOpacity="0.88" />
        <path d="M50 74 L42 120 L58 120 Z" fill={style.accent} fillOpacity="0.3" />
        <path d="M50 74 L42 120" fill="none" stroke={style.accent} strokeOpacity="0.35" strokeWidth="1" />
        <path d="M50 74 L58 120" fill="none" stroke={style.accent} strokeOpacity="0.35" strokeWidth="1" />
        {/* Ceinture */}
        <rect x="34" y="92" width="32" height="4" rx="2" fill={style.accent} fillOpacity="0.55" />

        {/* Reflet diagonal */}
        <polygon points="0,0 34,0 10,120 0,120" fill={`url(#${gid}-shine)`} />

        {/* Kanji élémentaire dans un badge */}
        <circle cx="50" cy="110" r="9" fill="#020617" fillOpacity="0.45" />
        <text
          x="50"
          y="115"
          textAnchor="middle"
          fontSize="11"
          fill={style.accent}
          fillOpacity="0.95"
          fontWeight="bold"
        >
          {style.kanji}
        </text>
      </svg>
    </div>
  );
}

export function ninjaRarityRing(rarity: string): string {
  return RARITY_RING[rarity] ?? RARITY_RING.fragment;
}
