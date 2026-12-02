/**
 * Effets sonores synthétisés (Web Audio API, aucun fichier audio requis) :
 * carillons courts joués lors des réclamations, avec préférence de son
 * persistée dans localStorage (activée par défaut).
 */

const SFX_KEY = "sic-sfx";

let ctx: AudioContext | null = null;

export function sfxEnabled(): boolean {
  if (typeof localStorage === "undefined") return true;
  return localStorage.getItem(SFX_KEY) !== "off";
}

export function setSfxEnabled(on: boolean): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(SFX_KEY, on ? "on" : "off");
}

function ensureCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Joue une note sinusoïdale avec enveloppe de décroissance. */
function tone(audio: AudioContext, freq: number, start: number, duration: number, gain = 0.06): void {
  const osc = audio.createOscillator();
  const vol = audio.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  const t0 = audio.currentTime + start;
  vol.gain.setValueAtTime(0.0001, t0);
  vol.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  vol.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(vol).connect(audio.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

/** Carillon de réclamation : arpège montant bref (do-mi-sol). */
export function playClaimSfx(): void {
  if (!sfxEnabled()) return;
  const audio = ensureCtx();
  if (!audio) return;
  tone(audio, 523.25, 0, 0.14);
  tone(audio, 659.25, 0.09, 0.14);
  tone(audio, 783.99, 0.18, 0.22);
}

/** Fanfare de succès : accord montant plus riche (do-mi-sol-do aigu). */
export function playAchievementSfx(): void {
  if (!sfxEnabled()) return;
  const audio = ensureCtx();
  if (!audio) return;
  tone(audio, 523.25, 0, 0.12);
  tone(audio, 659.25, 0.08, 0.12);
  tone(audio, 783.99, 0.16, 0.14);
  tone(audio, 1046.5, 0.24, 0.3, 0.07);
}
