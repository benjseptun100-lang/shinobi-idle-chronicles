/**
 * Portrait de ninja : illustration générée quand elle existe
 * (`public/art/ninja-<id>.webp`), sinon portrait SVG vectoriel par élément.
 * Cadrage à ratio fixe, anneau de rareté.
 */

import type { Ninja } from "../lib/game.ts";
import { ART } from "../assets/art.ts";

const ELEMENT_STYLE: Record<
  string,
  { kanji: string; from: string; to: string; accent: string }
> = {
  feu: { kanji: "炎", from: "#7f1d1d", to: "#dc2626", accent: "#fca5a5" },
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
  const generated = ART.ninjas[ninja.id];
  return (
    <div
      className={
        "relative overflow-hidden rounded-lg ring-2 " + frameClassName + " " + className
      }
      style={{ boxShadow: `0 0 14px ${style.accent}33` }}
      aria-hidden="true"
    >
      {generated ? (
        <img src={generated} alt="" className="h-full w-full object-cover" />
      ) : (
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
          <radialGradient id={`${gid}-glow`} cx="0.5" cy="0.3" r="0.7">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.25" />
            <stop offset="1" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Fond élémentaire */}
        <rect width="100" height="120" fill={`url(#${gid})`} />
        <rect width="100" height="120" fill={`url(#${gid}-glow)`} />

        {/* Ensō délavé derrière le personnage */}
        <circle
          cx="50"
          cy="58"
          r="34"
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.18"
          strokeWidth="3"
        />

        {/* Silhouette du shinobi */}
        <path
          d="M50 30 C38 30 32 40 32 52 C32 62 36 68 38 74 L62 74 C64 68 68 62 68 52 C68 40 62 30 50 30 Z"
          fill="#0f172a"
          fillOpacity="0.92"
        />
        {/* Bandeau frontal */}
        <rect x="30" y="44" width="40" height="8" rx="2" fill={style.accent} fillOpacity="0.9" />
        <path d="M70 46 L88 38 L84 52 Z" fill={style.accent} fillOpacity="0.75" />
        {/* Yeux */}
        <rect x="40" y="47" width="7" height="3.5" rx="1.5" fill="#0f172a" />
        <rect x="53" y="47" width="7" height="3.5" rx="1.5" fill="#0f172a" />
        {/* Épaules / kimono */}
        <path d="M24 96 C28 78 40 74 50 74 C60 74 72 78 76 96 L76 120 L24 120 Z" fill="#0f172a" fillOpacity="0.85" />
        <path d="M50 74 L44 120 L56 120 Z" fill={style.accent} fillOpacity="0.25" />

        {/* Kanji élémentaire */}
        <text
          x="50"
          y="112"
          textAnchor="middle"
          fontSize="20"
          fill="#ffffff"
          fillOpacity="0.85"
          fontWeight="bold"
        >
          {style.kanji}
        </text>
      </svg>
      )}
    </div>
  );
}

export function ninjaRarityRing(rarity: string): string {
  return RARITY_RING[rarity] ?? RARITY_RING.fragment;
}
