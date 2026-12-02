/**
 * Shinobi - Idle Chronicles :: transfert de sauvegarde.
 *
 * Export/import de la progression sous forme d'un code texte compact à
 * copier-coller : utile pour sauvegarder sa partie avant de changer
 * d'appareil ou de vider les données de navigation.
 *
 * Format du code : `SIC1.<base64 UTF-8 du JSON sérialisé>.<somme de contrôle>`
 * - la version de format (« SIC1 ») laissera place à une migration future ;
 * - la somme de contrôle FNV-1a 32 bits (base 36) détecte les erreurs de
 *   copie (caractère manquant ou modifié) avant la désérialisation ;
 * - l'encodage base64 est implémenté à la main sur Uint8Array : il
 *   fonctionne à l'identique dans le navigateur et sous Node (tests).
 */

import { deserialize, serialize, type FullSave } from "./game-save.ts";

const CODE_PREFIX = "SIC1";
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

// ---------------------------------------------------------------------------
// Base64 UTF-8 (sans dépendance d'environnement)
// ---------------------------------------------------------------------------

export function utf8Bytes(text: string): Uint8Array {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(text);
  }
  // Repli (tests Node sans TextEncoder global) : encodage manuel UTF-8.
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let cp = text.codePointAt(i)!;
    if (cp > 0xffff) i++; // paire de substitution
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000)
      out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else
      out.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      );
  }
  return new Uint8Array(out);
}

export function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += ALPHABET[b0 >> 2];
    out += ALPHABET[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? ALPHABET[((b1 & 15) << 2) | (b2 >> 6)] : "=";
    out += i + 2 < bytes.length ? ALPHABET[b2 & 63] : "=";
  }
  return out;
}

export function base64ToBytes(text: string): Uint8Array | null {
  const clean = text.replace(/=+$/, "");
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of clean) {
    const v = ALPHABET.indexOf(ch);
    if (v === -1) return null;
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(bytes);
}

export function bytesToUtf8(bytes: Uint8Array): string {
  if (typeof TextDecoder !== "undefined") {
    return new TextDecoder().decode(bytes);
  }
  // Repli : décodage manuel UTF-8.
  let out = "";
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i];
    let cp: number;
    if (b < 0x80) {
      cp = b;
      i += 1;
    } else if (b < 0xe0) {
      cp = ((b & 0x1f) << 6) | (bytes[i + 1] & 0x3f);
      i += 2;
    } else if (b < 0xf0) {
      cp = ((b & 0x0f) << 12) | ((bytes[i + 1] & 0x3f) << 6) | (bytes[i + 2] & 0x3f);
      i += 3;
    } else {
      cp =
        ((b & 0x07) << 18) |
        ((bytes[i + 1] & 0x3f) << 12) |
        ((bytes[i + 2] & 0x3f) << 6) |
        (bytes[i + 3] & 0x3f);
      i += 4;
    }
    out += String.fromCodePoint(cp);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Somme de contrôle
// ---------------------------------------------------------------------------

/** FNV-1a 32 bits, encodé en base 36 (compact, insensible à la casse à la lecture). */
function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

// ---------------------------------------------------------------------------
// Export / import
// ---------------------------------------------------------------------------

/** Encode une sauvegarde en code de transfert copiable. */
export function encodeSave(save: FullSave): string {
  const payload = bytesToBase64(utf8Bytes(serialize(save)));
  return `${CODE_PREFIX}.${payload}.${checksum(payload)}`;
}

/** Résultat du décodage d'un code de transfert. */
export type DecodeResult =
  | { ok: true; save: FullSave }
  | { ok: false; error: string };

/**
 * Décode un code de transfert. Tolérant aux blancs (espaces, retours à la
 * ligne) introduits par le copier-coller, mais strict sur la somme de
 * contrôle : toute divergence est rejetée.
 */
export function decodeSave(code: string, now = Date.now()): DecodeResult {
  const compact = code.trim().replace(/\s+/g, "");
  const parts = compact.split(".");
  if (parts.length !== 3 || parts[0] !== CODE_PREFIX) {
    return { ok: false, error: "Code illisible : il doit commencer par « SIC1. »." };
  }
  const [, payload, sum] = parts;
  if (!payload || !sum) {
    return { ok: false, error: "Code incomplet." };
  }
  if (checksum(payload) !== sum.toLowerCase()) {
    return { ok: false, error: "Somme de contrôle invalide : le code est corrompu ou mal copié." };
  }
  const bytes = base64ToBytes(payload);
  if (!bytes) {
    return { ok: false, error: "Contenu illisible (caractères invalides)." };
  }
  const json = bytesToUtf8(bytes);
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return { ok: false, error: "Sauvegarde illisible (JSON invalide)." };
  }
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    typeof (parsed as Record<string, unknown>).player !== "object"
  ) {
    return { ok: false, error: "Ce code ne contient pas une sauvegarde du jeu." };
  }
  const save = deserialize(json, now);
  return { ok: true, save };
}
