/**
 * Références des illustrations du jeu, thème « L'Ombre contre le monde
 * shinobi ». Les fichiers WebP sont décodés depuis `art/*.webp.b64` vers
 * `public/art/` par `scripts/build-art.mjs` (predev / prebuild).
 */

export const ART = {
  banner: "/art/banner.webp",
  village: "/art/village.webp",
  hero: "/art/hero.webp",
  victory: "/art/screen-victory.webp",
  defeat: "/art/screen-defeat.webp",
  enemies: {
    "m1-patrouille": "/art/enemy-m1.webp",
    "m2-recoltes": "/art/enemy-m2.webp",
    "m3-escorte": "/art/enemy-m3.webp",
    "m4-pont": "/art/enemy-m4.webp",
    "m5-ombre": "/art/enemy-m5.webp",
    "m6-repaire": "/art/enemy-m6.webp",
    "m7-garde": "/art/enemy-m7.webp",
    "m8-demon": "/art/enemy-m8.webp",
    "m9-sceau": "/art/enemy-m9.webp",
    "m10-kage": "/art/enemy-m10.webp",
  } as Record<string, string>,
  ninjas: {
    kaen: "/art/ninja-kaen.webp",
    raiden: "/art/ninja-raiden.webp",
    suzume: "/art/ninja-suzume.webp",
    mizu: "/art/ninja-mizu.webp",
    iwao: "/art/ninja-iwao.webp",
    hayate: "/art/ninja-hayate.webp",
    hinoko: "/art/ninja-hinoko.webp",
    yuki: "/art/ninja-yuki.webp",
    tsuchi: "/art/ninja-tsuchi.webp",
    akuma: "/art/ninja-akuma.webp",
    ryuji: "/art/ninja-ryuji.webp",
    kaguya: "/art/ninja-kaguya.webp",
    kasumi: "/art/ninja-kasumi.webp",
    shinra: "/art/ninja-shinra.webp",
    kurogane: "/art/ninja-kurogane.webp",
    amane: "/art/ninja-amane.webp",
  } as Record<string, string>,
} as const;
