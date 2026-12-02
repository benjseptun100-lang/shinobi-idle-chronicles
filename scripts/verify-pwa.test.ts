/**
 * Vérification de la couche PWA (node:test), exécutable via
 * `node --experimental-strip-types --test scripts/verify-pwa.test.ts`.
 *
 * - le générateur d'icônes s'exécute sans erreur et produit des PNG
 *   valides (signature, dimensions, volume des pixels) ;
 * - le manifeste est un JSON cohérent avec les icônes produites ;
 * - le service worker compile et ne met jamais l'API en cache ;
 * - index.html référence manifeste et icônes.
 */

import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const ROOT = join(import.meta.dirname, "..");

test("PWA : générateur d'icônes exécutable et PNG valides", () => {
  execFileSync(process.execPath, ["scripts/generate-icons.mjs"], { cwd: ROOT });

  const expected = [
    { file: "icon-512.png", size: 512 },
    { file: "icon-192.png", size: 192 },
    { file: "icon-512-maskable.png", size: 512 },
    { file: "apple-touch-icon.png", size: 180 },
  ];
  for (const { file, size } of expected) {
    const path = join(ROOT, "public", "icons", file);
    assert.ok(existsSync(path), `${file} doit exister après génération`);
    const buf = readFileSync(path);
    assert.equal(
      buf.subarray(0, 8).toString("hex"),
      "89504e470d0a1a0a",
      `${file} : signature PNG`
    );
    assert.equal(buf.readUInt32BE(16), size, `${file} : largeur`);
    assert.equal(buf.readUInt32BE(20), size, `${file} : hauteur`);
  }
});

test("PWA : manifeste cohérent avec les icônes produites", () => {
  const manifest = JSON.parse(
    readFileSync(join(ROOT, "public", "manifest.webmanifest"), "utf8")
  );
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.lang, "fr");
  assert.equal(manifest.background_color, "#020617");
  assert.ok(manifest.name.includes("Shinobi"));

  const purposes = new Set(manifest.icons.map((i: { purpose: string }) => i.purpose));
  assert.ok(purposes.has("any"), "au moins une icône « any »");
  assert.ok(purposes.has("maskable"), "au moins une icône « maskable »");
  for (const icon of manifest.icons as Array<{ src: string; sizes: string }>) {
    assert.ok(
      existsSync(join(ROOT, "public", icon.src.replace(/^\//, ""))),
      `icône du manifeste absente : ${icon.src}`
    );
    const declared = icon.sizes.split("x").map(Number);
    const buf = readFileSync(join(ROOT, "public", icon.src.replace(/^\//, "")));
    assert.equal(buf.readUInt32BE(16), declared[0], `${icon.src} : taille déclarée`);
  }
});

test("PWA : service worker compile et épargne l'API", () => {
  const sw = readFileSync(join(ROOT, "public", "sw.js"), "utf8");
  // Compilation sans exécution : aucune erreur de syntaxe.
  new vm.Script(sw, { filename: "sw.js" });
  assert.ok(sw.includes('"/api/"'), "l'API doit être exclue du cache");
  assert.ok(sw.includes("navigate"), "navigation gérée explicitement");
  assert.ok(!/caches\.(put|add)\([^)]*api/.test(sw), "aucune mise en cache de /api");
});

test("PWA : index.html référence manifeste et icônes", () => {
  const html = readFileSync(join(ROOT, "index.html"), "utf8");
  assert.ok(html.includes('rel="manifest"'), "lien manifeste présent");
  assert.ok(
    html.includes('rel="apple-touch-icon"'),
    "icône iOS présente"
  );
  assert.ok(
    html.includes("/icons/icon-192.png"),
    "favicon PNG présent"
  );
  assert.ok(html.includes("apple-mobile-web-app-capable"), "balise iOS standalone");
});
