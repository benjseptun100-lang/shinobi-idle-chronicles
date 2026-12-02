/**
 * Fonds d'écran d'événement : illustrations SVG générées par programme à
 * partir de la couleur d'accent et de l'icône de chaque événement. Aucun
 * fichier image requis : les motifs sont composés en SVG pur.
 */

/** Compose le SVG d'arrière-plan d'un événement (dégradé, halo, motifs). */
export function eventBackdropSvg(color: string, icon: string): string {
  const safeIcon = icon.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 300" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="fond" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${color}" stop-opacity="0.35"/>
      <stop offset="0.55" stop-color="${color}" stop-opacity="0.12"/>
      <stop offset="1" stop-color="#020617" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="halo" cx="0.82" cy="0.3" r="0.55">
      <stop offset="0" stop-color="${color}" stop-opacity="0.5"/>
      <stop offset="1" stop-color="${color}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="300" fill="url(#fond)"/>
  <rect width="800" height="300" fill="url(#halo)"/>
  <g stroke="${color}" stroke-opacity="0.18" fill="none">
    <path d="M0 240 Q 200 190 400 235 T 800 225"/>
    <path d="M0 265 Q 220 215 430 260 T 800 250"/>
    <path d="M0 290 Q 240 245 460 285 T 800 275"/>
  </g>
  <g fill="${color}" fill-opacity="0.22">
    <circle cx="120" cy="70" r="3"/>
    <circle cx="205" cy="130" r="2"/>
    <circle cx="310" cy="55" r="2.5"/>
    <circle cx="420" cy="105" r="2"/>
    <circle cx="540" cy="60" r="3"/>
    <circle cx="635" cy="135" r="2"/>
    <circle cx="715" cy="85" r="2.5"/>
  </g>
  <text x="742" y="212" font-size="150" text-anchor="middle" opacity="0.16">${safeIcon}</text>
</svg>`;
}

/** URI de données prête pour un arrière-plan CSS. */
export function eventBackdropDataUri(color: string, icon: string): string {
  return `data:image/svg+xml,${encodeURIComponent(eventBackdropSvg(color, icon))}`;
}
