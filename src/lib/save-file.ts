/**
 * Fichier de sauvegarde chiffré : export téléchargeable et import, en
 * complément du code de transfert texte. Chiffrement AES-GCM 256 bits, clé
 * dérivée du mot de passe par PBKDF2 (SHA-256, 100 000 itérations).
 * Format du fichier : `SICENC1.<sel base64>.<iv base64>.<chiffre base64>`.
 */

import {
  base64ToBytes,
  bytesToBase64,
  bytesToUtf8,
  utf8Bytes,
} from "./save-transfer.ts";

/** Magie du format de fichier chiffré. */
export const FILE_MAGIC = "SICENC1";
/** Itérations PBKDF2 pour la dérivation de clé. */
export const PBKDF2_ITERATIONS = 100_000;
/** Longueur minimale du mot de passe. */
export const MIN_PASSWORD_LENGTH = 4;

function subtle(): SubtleCrypto | null {
  const c = (globalThis as { crypto?: { subtle?: SubtleCrypto } }).crypto;
  return c?.subtle ?? null;
}

async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const s = subtle();
  if (!s) throw new Error("Chiffrement indisponible sur cet appareil.");
  const base = await s.importKey("raw", utf8Bytes(password), "PBKDF2", false, ["deriveKey"]);
  return s.deriveKey(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/** Chiffre un JSON de sauvegarde en contenu de fichier `SICENC1`. */
export async function encryptSaveText(json: string, password: string): Promise<string> {
  const s = subtle();
  if (!s) throw new Error("Chiffrement indisponible sur cet appareil.");
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Le mot de passe doit compter au moins ${MIN_PASSWORD_LENGTH} caractères.`);
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const cipher = new Uint8Array(await s.encrypt({ name: "AES-GCM", iv }, key, utf8Bytes(json)));
  return `${FILE_MAGIC}.${bytesToBase64(salt)}.${bytesToBase64(iv)}.${bytesToBase64(cipher)}`;
}

/** Déchiffre un contenu de fichier `SICENC1` en JSON de sauvegarde. */
export async function decryptSaveText(payload: string, password: string): Promise<string> {
  const s = subtle();
  if (!s) throw new Error("Déchiffrement indisponible sur cet appareil.");
  const parts = payload.trim().split(".");
  if (parts.length !== 4 || parts[0] !== FILE_MAGIC) {
    throw new Error("Fichier illisible : format de sauvegarde inattendu.");
  }
  const salt = base64ToBytes(parts[1]);
  const iv = base64ToBytes(parts[2]);
  const cipher = base64ToBytes(parts[3]);
  if (!salt || !iv || !cipher) {
    throw new Error("Fichier illisible : données tronquées.");
  }
  const key = await deriveKey(password, salt);
  try {
    const plain = await s.decrypt({ name: "AES-GCM", iv }, key, cipher);
    return bytesToUtf8(new Uint8Array(plain));
  } catch {
    throw new Error("Mot de passe incorrect ou fichier corrompu.");
  }
}

/** Nom de fichier d'export proposé au téléchargement. */
export function saveFileName(now = new Date()): string {
  return `shinobi-sauvegarde-${now.toISOString().slice(0, 10)}.sic`;
}

/** Déclenche le téléchargement du fichier chiffré (no-op hors navigateur). */
export function downloadSaveFile(content: string, now = new Date()): void {
  if (
    typeof document === "undefined" ||
    typeof Blob === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return;
  }
  const blob = new Blob([content], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = saveFileName(now);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** Lit le contenu texte d'un fichier choisi par l'utilisateur. */
export async function readSaveFile(file: { text(): Promise<string> }): Promise<string> {
  return file.text();
}
