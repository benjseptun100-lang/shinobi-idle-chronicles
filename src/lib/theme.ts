/**
 * Thème clair/sombre : préférence persistée (auto, clair, sombre) avec
 * respect de la préférence système en mode auto. Le mode clair remappe
 * la palette sombre via la classe `light` sur l'élément racine.
 */

const THEME_KEY = "sic-theme";

export type ThemePref = "auto" | "light" | "dark";

export function getThemePref(): ThemePref {
  if (typeof localStorage === "undefined") return "auto";
  const v = localStorage.getItem(THEME_KEY);
  return v === "light" || v === "dark" ? v : "auto";
}

export function setThemePref(pref: ThemePref): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(THEME_KEY, pref);
}

/** Le système préfère-t-il le sombre ? (sombre par défaut sans navigateur) */
export function systemPrefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** Thème réellement appliqué selon la préférence et le système. */
export function resolveTheme(pref: ThemePref): "light" | "dark" {
  if (pref === "light") return "light";
  if (pref === "dark") return "dark";
  return systemPrefersDark() ? "dark" : "light";
}

/** Applique le thème au document et retourne le thème résolu. */
export function applyTheme(pref: ThemePref): "light" | "dark" {
  const resolved = resolveTheme(pref);
  if (typeof document === "undefined") return resolved;
  document.documentElement.classList.toggle("light", resolved === "light");
  return resolved;
}

/** Cycle de la préférence : auto, clair, sombre, puis de nouveau auto. */
export function nextThemePref(pref: ThemePref): ThemePref {
  if (pref === "auto") return "light";
  if (pref === "light") return "dark";
  return "auto";
}
