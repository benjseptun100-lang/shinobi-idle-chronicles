/**
 * Décode les illustrations `art/*.webp.b64` vers `public/art/*.webp`.
 * Exécuté automatiquement avant `dev` et `build` (scripts predev / prebuild),
 * y compris sur Vercel : les images finissent servies depuis /art/*.webp.
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const srcDir = join(process.cwd(), "art");
const outDir = join(process.cwd(), "public", "art");

mkdirSync(outDir, { recursive: true });

let count = 0;
for (const file of readdirSync(srcDir)) {
  if (!file.endsWith(".webp.b64")) continue;
  const b64 = readFileSync(join(srcDir, file), "utf8").replace(/\s+/g, "");
  const buf = Buffer.from(b64, "base64");
  if (buf.subarray(0, 4).toString("ascii") !== "RIFF" || buf.subarray(8, 12).toString("ascii") !== "WEBP") {
    throw new Error(`Charge base64 invalide (en-tête WebP absent) : ${file}`);
  }
  writeFileSync(join(outDir, file.replace(/\.b64$/, "")), buf);
  count++;
}

if (count === 0) {
  throw new Error("Aucune illustration trouvée dans art/ (fichiers *.webp.b64 attendus).");
}

console.log(`Illustrations décodées : ${count} fichiers vers public/art/`);
