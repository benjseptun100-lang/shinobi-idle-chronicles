/**
 * Génère les icônes PWA (`public/icons/*.png`) entièrement par le code :
 * un emblème shuriken quatre branches sur fond ardoise, avec
 * suréchantillonnage 4x4 pour l'anticrénelage. Aucune dépendance externe :
 * l'encodage PNG (CRC32, IHDR, IDAT via zlib) est implémenté ici.
 *
 * Exécuté automatiquement avant `dev` et `build` (scripts predev /
 * prebuild), y compris sur Vercel : les icônes finissent servies depuis
 * /icons/*.png. Chaque fichier écrit est relu et validé (signature,
 * dimensions, taille des données décompressées).
 */

import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import { deflateSync, inflateSync } from "node:zlib";
import { join } from "node:path";

const outDir = join(process.cwd(), "public", "icons");
mkdirSync(outDir, { recursive: true });

// ---------------------------------------------------------------------------
// Encodeur PNG (truecolor RGBA, filtre 0)
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // profondeur : 8 bits
  ihdr[9] = 6; // type de couleur : RGBA
  // scanlines avec octet de filtre 0
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 4)] = 0;
    rgba.copy(raw, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Relit un PNG et vérifie signature, dimensions et volume des données. */
function verifyPng(file, width, height) {
  const buf = readFileSync(file);
  if (buf.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
    throw new Error(`Signature PNG invalide : ${file}`);
  }
  if (buf.readUInt32BE(16) !== width || buf.readUInt32BE(20) !== height) {
    throw new Error(`Dimensions inattendues dans ${file}`);
  }
  // Premier IDAT : gonfler et vérifier la taille des scanlines.
  let off = 8;
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.subarray(off + 4, off + 8).toString("ascii");
    if (type === "IDAT") {
      const raw = inflateSync(buf.subarray(off + 8, off + 8 + len));
      if (raw.length !== height * (1 + width * 4)) {
        throw new Error(`Volume de pixels inattendu dans ${file}`);
      }
      return true;
    }
    off += 12 + len;
  }
  throw new Error(`Aucun IDAT dans ${file}`);
}

// ---------------------------------------------------------------------------
// Dessin de l'emblème shuriken
// ---------------------------------------------------------------------------

const BG = [0x02, 0x06, 0x17, 0xff]; // slate-950
const BLADE = [0xf5, 0x9e, 0x0b, 0xff]; // amber-500
const BLADE_DARK = [0xb4, 0x53, 0x09, 0xff]; // amber-700 (anneau central)

/**
 * Rayon du shuriken pour l'angle θ : quatre pointes le long des axes,
 * creux à 45°. Renvoie une valeur en [0, 1] (fraction du rayon maximal).
 */
function bladeRadius(theta) {
  const f = Math.abs(Math.cos(2 * theta)) ** 0.7;
  return 0.14 + 0.86 * f;
}

/** Appartenance d'un point (coordonnées centrées, unités de rayon max). */
function insideShuriken(x, y, scale) {
  const r = Math.hypot(x, y) / scale;
  if (r > 1) return false;
  const theta = Math.atan2(y, x);
  if (r > bladeRadius(theta)) return false;
  return r > 0.13; // trou central
}

/** Couleur RGBA d'un pixel (suréchantillonnage 4x4). */
function pixelColor(px, py, size, scale) {
  const SS = 4;
  let hit = 0;
  let ring = 0;
  for (let sy = 0; sy < SS; sy++) {
    for (let sx = 0; sx < SS; sx++) {
      const x = (px + (sx + 0.5) / SS) / size - 0.5;
      const y = (py + (sy + 0.5) / SS) / size - 0.5;
      if (insideShuriken(x, y, scale / size)) {
        hit++;
        const r = Math.hypot(x, y) / (scale / size);
        if (r < 0.22) ring++;
      }
    }
  }
  const cov = hit / (SS * SS);
  if (cov === 0) return BG;
  const base = ring / (SS * SS) > cov / 2 ? BLADE_DARK : BLADE;
  const a = Math.round(cov * 255);
  // Composition sur fond opaque : l'icône reste valide partout (iOS, maskable).
  return [
    Math.round(BG[0] * (1 - cov) + base[0] * cov),
    Math.round(BG[1] * (1 - cov) + base[1] * cov),
    Math.round(BG[2] * (1 - cov) + base[2] * cov),
    255,
  ];
}

function renderIcon(size, scale) {
  const rgba = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const [r, g, b, a] = pixelColor(px, py, size, scale);
      const i = (py * size + px) * 4;
      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = a;
    }
  }
  return rgba;
}

// ---------------------------------------------------------------------------
// Génération
// ---------------------------------------------------------------------------

const icons = [
  // scale = rayon maximal du shuriken en pixels (le canevas offre size/2).
  { file: "icon-512.png", size: 512, scale: 200 }, // ~78 % du demi-canevas
  { file: "icon-192.png", size: 192, scale: 75 },
  { file: "icon-512-maskable.png", size: 512, scale: 154 }, // zone sûre ~60 %
  { file: "apple-touch-icon.png", size: 180, scale: 70 }, // iOS, coins arrondis par l'OS
];

for (const { file, size, scale } of icons) {
  const png = encodePng(size, size, renderIcon(size, scale));
  const target = join(outDir, file);
  writeFileSync(target, png);
  verifyPng(target, size, size);
  console.log(`Icône générée : public/icons/${file} (${png.length} octets, validée)`);
}
