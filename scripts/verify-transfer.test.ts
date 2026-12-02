/**
 * Vérification du transfert de sauvegarde (node:test), exécutable via
 * `node --experimental-strip-types --test scripts/verify-transfer.test.ts`.
 *
 * Nécessite zod (via src/lib/game-save.ts) ; le test est ignoré si zod
 * est absent (bac à sable sans node_modules).
 */

import test from "node:test";
import assert from "node:assert/strict";

function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

test("transfert : aller-retour export/import complet", async (t) => {
  let save: typeof import("../src/lib/game-save.ts");
  let transfer: typeof import("../src/lib/save-transfer.ts");
  try {
    save = await import("../src/lib/game-save.ts");
    transfer = await import("../src/lib/save-transfer.ts");
  } catch {
    t.skip("zod indisponible : transfert ignoré sans node_modules");
    return;
  }

  const s = save.createDefaultSave(1_000);
  s.player.pseudo = "Ombre";
  s.player.level = 21;
  s.player.ryo = 12_345;
  s.player.fragments = 678;
  s.player.ninjas = ["kaen", "mizu"];
  s.player.team = ["kaen", "mizu"];
  s.player.ninjaGrades = { kaen: 4, mizu: 2 };
  s.equipment.owned = ["kunai"];
  s.equipment.levels = { kunai: 3 };
  s.guild = { guildId: "feu-cendre", contribution: 130, joinedAt: 999 };
  s.missions.cleared = ["m1-patrouille"];

  const code = transfer.encodeSave(s);
  assert.ok(code.startsWith("SIC1."), "le code commence par SIC1.");
  assert.equal(code.split(".").length, 3, "trois segments : préfixe, charge utile, somme");

  const decoded = transfer.decodeSave(code, 2_000);
  assert.equal(decoded.ok, true);
  if (!decoded.ok) return;
  assert.equal(decoded.save.player.pseudo, "Ombre");
  assert.equal(decoded.save.player.level, 21);
  assert.equal(decoded.save.player.ryo, 12_345);
  assert.equal(decoded.save.player.fragments, 678);
  assert.deepEqual(decoded.save.player.team, ["kaen", "mizu"]);
  assert.equal(decoded.save.player.ninjaGrades.kaen, 4);
  assert.deepEqual(decoded.save.equipment.owned, ["kunai"]);
  assert.equal(decoded.save.equipment.levels.kunai, 3);
  assert.equal(decoded.save.guild?.guildId, "feu-cendre");
  assert.equal(decoded.save.guild?.contribution, 130);
  assert.deepEqual(decoded.save.missions.cleared, ["m1-patrouille"]);
});

test("transfert : rejets explicites", async (t) => {
  let save: typeof import("../src/lib/game-save.ts");
  let transfer: typeof import("../src/lib/save-transfer.ts");
  try {
    save = await import("../src/lib/game-save.ts");
    transfer = await import("../src/lib/save-transfer.ts");
  } catch {
    t.skip("zod indisponible : transfert ignoré sans node_modules");
    return;
  }

  const code = transfer.encodeSave(save.createDefaultSave(1_000));

  // Somme de contrôle altérée.
  const parts = code.split(".");
  const corrupted = `${parts[0]}.${parts[1]}.${(parseInt(parts[2], 36) + 1).toString(36)}`;
  const badSum = transfer.decodeSave(corrupted);
  assert.equal(badSum.ok, false);

  // Caractère modifié dans la charge utile.
  const payloadChars = parts[1].split("");
  payloadChars[5] = payloadChars[5] === "A" ? "B" : "A";
  const badPayload = transfer.decodeSave(`${parts[0]}.${payloadChars.join("")}.${parts[2]}`);
  assert.equal(badPayload.ok, false);

  // Préfixe inconnu.
  assert.equal(transfer.decodeSave("XXX1." + parts[1] + "." + parts[2]).ok, false);
  // Code vide ou incomplet.
  assert.equal(transfer.decodeSave("").ok, false);
  assert.equal(transfer.decodeSave("SIC1").ok, false);
  assert.equal(transfer.decodeSave("SIC1..").ok, false);

  // Blancs de copier-coller tolérés.
  const spaced = transfer.decodeSave("  " + code.slice(0, 20) + "\n" + code.slice(20) + "  ");
  assert.equal(spaced.ok, true);

  // JSON valide mais qui n'est pas une sauvegarde, avec une somme correcte :
  // la structure doit être rejetée (pas de repli silencieux sur l'état par défaut).
  const fakeJson = JSON.stringify({ toto: 1 });
  const b64 = Buffer.from(fakeJson, "utf8").toString("base64");
  const forged = `SIC1.${b64}.${fnv1a(b64)}`;
  const notASave = transfer.decodeSave(forged);
  assert.equal(notASave.ok, false, "un JSON étranger doit être refusé même avec une somme valide");
});

test("fichier chiffré : aller-retour, rejets et téléchargement défensif", async (t) => {
  let save: typeof import("../src/lib/game-save.ts");
  let file: typeof import("../src/lib/save-file.ts");
  try {
    save = await import("../src/lib/game-save.ts");
    file = await import("../src/lib/save-file.ts");
  } catch {
    t.skip("zod indisponible : fichier chiffré ignoré sans node_modules");
    return;
  }

  const s = save.createDefaultSave(1_000);
  s.player.pseudo = "Ombre";
  s.player.level = 21;
  const json = save.serialize(s);

  // aller-retour complet
  const payload = await file.encryptSaveText(json, "kage-secret");
  const parts = payload.split(".");
  assert.equal(parts.length, 4, "quatre segments : magie, sel, iv, chiffre");
  assert.equal(parts[0], "SICENC1", "magie du format");
  const decrypted = await file.decryptSaveText(payload, "kage-secret");
  assert.equal(decrypted, json, "contenu identique après aller-retour");
  const restored = save.deserialize(decrypted, 2_000);
  assert.equal(restored.player.pseudo, "Ombre");
  assert.equal(restored.player.level, 21);

  // mot de passe erroné : rejet explicite
  await assert.rejects(file.decryptSaveText(payload, "autre-mot-de-passe"), /incorrect|corrompu/);

  // mot de passe trop court : refus à l'export
  await assert.rejects(file.encryptSaveText(json, "abc"), /au moins 4/);

  // format altéré : rejets explicites
  await assert.rejects(file.decryptSaveText("SICENC1.x", "kage-secret"), /illisible/);
  await assert.rejects(file.decryptSaveText("XXX1.a.b.c", "kage-secret"), /illisible/);
  await assert.rejects(file.decryptSaveText("", "kage-secret"), /illisible/);

  // nom de fichier et téléchargement : no-op sans navigateur, sans erreur
  assert.ok(file.saveFileName(new Date(2026, 11, 2)).startsWith("shinobi-sauvegarde-2026-12-02"));
  file.downloadSaveFile(payload);
});
