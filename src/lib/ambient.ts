/**
 * Musique d'ambiance générative (Web Audio API, aucun fichier audio) :
 * boucles courtes par zone (village, missions, épreuves du Kage), pilotées
 * par la même préférence de son que les effets (clé sic-sfx). Le contexte
 * audio n'est débloqué qu'après un geste utilisateur (politique d'autoplay).
 */

import { sfxEnabled } from "./sfx.ts";

export type AmbientZone = "village" | "missions" | "epreuves";

interface ZoneSpec {
  /** Intervalle entre deux pas de la boucle, en ms. */
  stepMs: number;
  /** Forme d'onde de la mélodie. */
  wave: OscillatorType;
  /** Gamme de la mélodie (fréquences en Hz). */
  scale: number[];
  /** Motif d'indices dans la gamme (null = silence). */
  pattern: (number | null)[];
  /** Note de basse (Hz), ou null pour aucune basse. */
  bass: number | null;
  /** Un pas de basse tous les N pas. */
  bassEvery: number;
  /** Volume de la mélodie. */
  gain: number;
  /** Fréquence de coupure du filtre passe-bas (Hz). */
  cutoff: number;
}

/** Spécifications des trois zones : village paisible, missions tendues, épreuves épiques. */
export const AMBIENT_ZONES: Record<AmbientZone, ZoneSpec> = {
  village: {
    stepMs: 700,
    wave: "triangle",
    scale: [262, 294, 330, 392, 440, 523],
    pattern: [0, null, 2, null, 4, null, 3, null, 5, null, 2, null, 1, null, 3, null],
    bass: 131,
    bassEvery: 8,
    gain: 0.035,
    cutoff: 1800,
  },
  missions: {
    stepMs: 450,
    wave: "sawtooth",
    scale: [220, 262, 294, 330, 392, 440],
    pattern: [0, 0, null, 2, 3, null, 2, null, 4, 3, null, 2, 1, null, 0, null],
    bass: 110,
    bassEvery: 4,
    gain: 0.03,
    cutoff: 900,
  },
  epreuves: {
    stepMs: 320,
    wave: "sawtooth",
    scale: [165, 196, 220, 247, 294, 330],
    pattern: [0, 2, 3, 2, 0, 2, 4, 5, 0, 2, 3, 4, 5, 4, 3, 2],
    bass: 82.41,
    bassEvery: 2,
    gain: 0.04,
    cutoff: 1200,
  },
};

let ctx: AudioContext | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let zone: AmbientZone | null = null;
let step = 0;

function ensureCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Joue une note filtrée avec enveloppe de décroissance. */
function note(audio: AudioContext, freq: number, at: number, duration: number, spec: ZoneSpec, gain: number): void {
  const osc = audio.createOscillator();
  const vol = audio.createGain();
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = spec.cutoff;
  osc.type = spec.wave;
  osc.frequency.value = freq;
  vol.gain.setValueAtTime(0.0001, at);
  vol.gain.exponentialRampToValueAtTime(gain, at + 0.04);
  vol.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  osc.connect(filter).connect(vol).connect(audio.destination);
  osc.start(at);
  osc.stop(at + duration + 0.05);
}

function tick(): void {
  if (!sfxEnabled()) {
    stopAmbient();
    return;
  }
  const audio = ensureCtx();
  if (!audio || zone === null) return;
  const spec = AMBIENT_ZONES[zone];
  const at = audio.currentTime + 0.06;
  const idx = spec.pattern[step % spec.pattern.length];
  if (idx !== null && idx !== undefined) {
    note(audio, spec.scale[idx % spec.scale.length], at, (spec.stepMs / 1000) * 0.9, spec, spec.gain);
  }
  if (spec.bass !== null && step % spec.bassEvery === 0) {
    note(audio, spec.bass, at, Math.min(1.2, (spec.stepMs / 1000) * spec.bassEvery * 0.9), spec, spec.gain * 0.8);
  }
  step += 1;
}

function startIfEnabled(): void {
  if (!sfxEnabled() || typeof window === "undefined" || zone === null) return;
  if (timer !== null) clearInterval(timer);
  step = 0;
  timer = setInterval(tick, AMBIENT_ZONES[zone].stepMs);
}

/** Sélectionne la zone d'ambiance et (re)démarre la boucle si le son est actif. */
export function setAmbientZone(next: AmbientZone): void {
  zone = next;
  startIfEnabled();
}

/** Coupe la boucle en cours (le son est réactivable via setAmbientZone). */
export function stopAmbient(): void {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
}

/** Zone d'ambiance souhaitée (même lorsque le son est coupé). */
export function ambientZone(): AmbientZone | null {
  return zone;
}

/** Débloque le contexte audio après un geste utilisateur, puis reprend la boucle. */
export function primeAmbientAudio(): void {
  const audio = ensureCtx();
  if (audio && audio.state === "suspended") void audio.resume();
  if (zone !== null && timer === null) startIfEnabled();
}

/** Reprise après réactivation du son (même bascule que les effets). */
export function resumeAmbientIfEnabled(): void {
  startIfEnabled();
}
