/**
 * Mini-jeux ninja : Réflexe, Sceau du parchemin, Lancer de shuriken,
 * Parade du sabre, Pont de corde et Énigme du Sage.
 * Règles de scoring : `lib/mini-games.ts`.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import type { UseGameProgress } from "../hooks/use-game-progress.ts";
import {
  ENIGME_POOL,
  ENIGME_ROUNDS,
  MINI_GAMES,
  PONT_ROUNDS,
  REFLEXE_SUCCESS_MS,
  SHURIKEN_DURATION_MS,
  type EnigmeQuestion,
  type MiniGameId,
} from "../lib/mini-games.ts";

const SEAL_SIGNS = ["bird", "boar", "dog", "dragon", "horse", "monkey"];
const SEAL_EMOJI: Record<string, string> = {
  bird: "🐦", boar: "🐗", dog: "🐕", dragon: "🐉", horse: "🐴", monkey: "🐒",
};

function formatNumber(n: number): string {
  return n.toLocaleString("fr-FR");
}

export default function MiniGames({ game }: { game: UseGameProgress }) {
  const best = game.save.miniGames;
  return (
    <section className="space-y-4">
      <h3 className="text-lg font-semibold">Mini-jeux ninja</h3>
      <div className="grid gap-4 lg:grid-cols-2">
        <MiniGameReflex game={game} />
        <MiniGameSeal game={game} />
        <MiniGameShuriken game={game} />
        <MiniGameParade game={game} />
        <MiniGamePont game={game} />
        <MiniGameEnigme game={game} />
      </div>
      <p className="text-xs text-slate-500">
        Records :{" "}
        {MINI_GAMES.map((m) => (
          <span key={m.id} className="ml-2 inline-block">
            {m.name}{" "}
            <span className="text-amber-300">
              {best[m.id] !== undefined
                ? m.id === "reflexe"
                  ? `${best[m.id]} ms`
                  : formatNumber(best[m.id] as number)
                : "—"}
            </span>
          </span>
        ))}
      </p>
    </section>
  );
}

// --- Réflexe -----------------------------------------------------------------

function MiniGameReflex({ game }: { game: UseGameProgress }) {
  const [phase, setPhase] = useState<"idle" | "waiting" | "ready" | "done">("idle");
  const [result, setResult] = useState<string | null>(null);
  const startedAt = useRef(0);
  const timer = useRef<number | null>(null);

  useEffect(() => () => {
    if (timer.current) window.clearTimeout(timer.current);
  }, []);

  const start = () => {
    setResult(null);
    setPhase("waiting");
    timer.current = window.setTimeout(() => {
      startedAt.current = performance.now();
      setPhase("ready");
    }, 900 + Math.random() * 2200);
  };

  const hit = () => {
    if (phase === "ready") {
      const ms = Math.round(performance.now() - startedAt.current);
      const r = game.actions.finishMiniGame("reflexe", ms);
      setResult(
        `${ms} ms : +${r?.exp ?? 0} exp, +${r?.ryo ?? 0} ryō${r?.isRecord ? " — nouveau record !" : ""}`
      );
      setPhase("done");
    } else if (phase === "waiting") {
      if (timer.current) window.clearTimeout(timer.current);
      setResult("Trop tôt ! Le sceau n'était pas prêt.");
      setPhase("idle");
    }
  };

  const def = MINI_GAMES[0];
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <h4 className="font-semibold">{def.name}</h4>
      <p className="mt-1 text-xs text-slate-400">{def.description}</p>
      <button
        onClick={phase === "idle" || phase === "done" ? start : hit}
        className={
          "mt-3 h-24 w-full rounded-xl text-sm font-semibold transition-all duration-300 " +
          (phase === "ready"
            ? "bg-amber-500 text-slate-950 animate-pop shadow-[0_0_30px] shadow-amber-500/40"
            : phase === "waiting"
              ? "bg-slate-800 text-slate-500"
              : "bg-slate-700 hover:bg-slate-600")
        }
      >
        {phase === "ready" ? "MAINTENANT !" : phase === "waiting" ? "Patience…" : "Commencer"}
      </button>
      <p className="mt-1 text-[11px] text-slate-500">
        Réussite à {REFLEXE_SUCCESS_MS} ms ou moins.
      </p>
      {result && <p className="mt-2 text-xs text-amber-300 animate-fade-in">{result}</p>}
    </div>
  );
}

// --- Sceau du parchemin --------------------------------------------------------

function MiniGameSeal({ game }: { game: UseGameProgress }) {
  const [sequence, setSequence] = useState<string[]>([]);
  const [inputIndex, setInputIndex] = useState(0);
  const [phase, setPhase] = useState<"idle" | "showing" | "input" | "won" | "lost">("idle");
  const [message, setMessage] = useState<string | null>(null);

  const startRound = () => {
    const length = 3 + Math.floor(Math.random() * 2); // 3 ou 4 signes
    const seq = Array.from({ length }, () => SEAL_SIGNS[Math.floor(Math.random() * SEAL_SIGNS.length)]);
    setSequence(seq);
    setInputIndex(0);
    setMessage(null);
    setPhase("showing");
    seq.forEach((_, i) => window.setTimeout(() => setInputIndex(i + 1), 700 * (i + 1)));
    window.setTimeout(() => {
      setPhase("input");
      setInputIndex(0);
    }, 700 * (seq.length + 1));
  };

  const press = (sign: string) => {
    if (phase !== "input") return;
    if (sequence[inputIndex] === sign) {
      if (inputIndex + 1 >= sequence.length) {
        const r = game.actions.finishMiniGame("sceau", sequence.length);
        setMessage(`Sceau réussi : +${r?.exp ?? 0} exp, +${r?.ryo ?? 0} ryō.`);
        setPhase("won");
      } else {
        setInputIndex(inputIndex + 1);
      }
    } else {
      setMessage("Sceau rompu. Réessayez.");
      setPhase("lost");
    }
  };

  const def = MINI_GAMES[1];
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <h4 className="font-semibold">{def.name}</h4>
      <p className="mt-1 text-xs text-slate-400">{def.description}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {SEAL_SIGNS.map((s) => (
          <button
            key={s}
            onClick={() => press(s)}
            disabled={phase !== "input"}
            className={
              "h-11 w-11 rounded-lg text-xl transition-transform " +
              (phase === "input"
                ? "bg-slate-700 hover:scale-110 hover:bg-slate-600"
                : phase === "showing" && sequence[inputIndex - 1] === s
                  ? "bg-amber-500 scale-110"
                  : "bg-slate-800 opacity-60")
            }
          >
            {SEAL_EMOJI[s]}
          </button>
        ))}
      </div>
      <button
        onClick={startRound}
        disabled={phase === "showing"}
        className="mt-3 w-full rounded-lg bg-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-600 disabled:opacity-50 transition-colors"
      >
        {phase === "showing" ? "Observez…" : "Nouveau parchemin"}
      </button>
      {message && <p className="mt-2 text-xs text-amber-300 animate-fade-in">{message}</p>}
    </div>
  );
}

// --- Lancer de shuriken --------------------------------------------------------

interface Target {
  id: number;
  x: number;
  y: number;
}

function MiniGameShuriken({ game }: { game: UseGameProgress }) {
  const [phase, setPhase] = useState<"idle" | "playing" | "done">("idle");
  const [timeLeft, setTimeLeft] = useState(SHURIKEN_DURATION_MS / 1000);
  const [hits, setHits] = useState(0);
  const [misses, setMisses] = useState(0);
  const [targets, setTargets] = useState<Target[]>([]);
  const [result, setResult] = useState<string | null>(null);
  const idRef = useRef(0);

  const stopAll = useRef(() => {});
  useEffect(() => () => stopAll.current(), []);

  const start = () => {
    setHits(0);
    setMisses(0);
    setResult(null);
    setPhase("playing");
    setTimeLeft(SHURIKEN_DURATION_MS / 1000);

    let elapsed = 0;
    const tick = window.setInterval(() => {
      elapsed += 1;
      setTimeLeft(SHURIKEN_DURATION_MS / 1000 - elapsed);
      // Une nouvelle cible toutes les secondes.
      const t: Target = {
        id: idRef.current++,
        x: 8 + Math.random() * 84,
        y: 10 + Math.random() * 78,
      };
      setTargets((ts) => [...ts, t]);
      // Les cibles non touchées disparaissent après 1,4 s (ratées).
      window.setTimeout(() => {
        setTargets((ts) => {
          if (ts.some((x) => x.id === t.id)) {
            setMisses((m) => m + 1);
            return ts.filter((x) => x.id !== t.id);
          }
          return ts;
        });
      }, 1400);
      if (elapsed >= SHURIKEN_DURATION_MS / 1000) {
        window.clearInterval(tick);
        finish();
      }
    }, 1000);

    const finish = () => {
      setPhase("done");
      setTargets([]);
    };
    stopAll.current = () => {
      window.clearInterval(tick);
      setTargets([]);
    };
  };

  const hitTarget = (id: number) => {
    setTargets((ts) => ts.filter((x) => x.id !== id));
    setHits((h) => h + 1);
  };

  const report = () => {
    if (phase === "done" && result === null) {
      const r = game.actions.finishMiniGame("shuriken", hits, misses);
      setResult(
        `${hits} cibles touchées (${misses} manquées) : +${r?.exp ?? 0} exp, +${r?.ryo ?? 0} ryō${r?.isRecord ? " — record !" : ""}`
      );
    }
  };

  const def = MINI_GAMES[2];
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-baseline justify-between">
        <h4 className="font-semibold">{def.name}</h4>
        {phase === "playing" && (
          <span className="text-xs text-amber-300">{timeLeft} s</span>
        )}
      </div>
      <p className="mt-1 text-xs text-slate-400">{def.description}</p>
      <div className="relative mt-3 h-40 w-full overflow-hidden rounded-xl border border-slate-700 bg-[radial-gradient(ellipse_at_50%_40%,#1e293b,#0f172a)]">
        {phase === "playing" &&
          targets.map((t) => (
            <button
              key={t.id}
              onClick={() => hitTarget(t.id)}
              className="absolute h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-500 text-lg text-slate-950 animate-pop hover:scale-110"
              style={{ left: `${t.x}%`, top: `${t.y}%` }}
              aria-label="Cible"
            >
              🎯
            </button>
          ))}
        {phase !== "playing" && (
          <button
            onClick={phase === "idle" ? start : report}
            className="absolute inset-0 flex items-center justify-center text-sm font-medium text-slate-300 hover:bg-slate-800/40 transition-colors"
          >
            {phase === "idle" ? "Commencer" : "Compter les points"}
          </button>
        )}
      </div>
      {result && <p className="mt-2 text-xs text-amber-300 animate-fade-in">{result}</p>}
    </div>
  );
}

// --- Parade du sabre ------------------------------------------------------------

function MiniGameParade({ game }: { game: UseGameProgress }) {
  const [phase, setPhase] = useState<"idle" | "playing" | "done">("idle");
  const [incoming, setIncoming] = useState<{ id: number; x: number } | null>(null);
  const [blocks, setBlocks] = useState(0);
  const [missed, setMissed] = useState(0);
  const [result, setResult] = useState<string | null>(null);
  const stateRef = useRef({ blocks: 0, missed: 0 });
  const timers = useRef<number[]>([]);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => () => clearTimers(), []);

  const start = () => {
    setBlocks(0);
    setMissed(0);
    setResult(null);
    setPhase("playing");
    stateRef.current = { blocks: 0, missed: 0 };

    const TOTAL = 8;
    const GAP = 1100;
    for (let i = 0; i < TOTAL; i++) {
      const t = window.setTimeout(() => {
        setIncoming({ id: i, x: 10 + Math.random() * 80 });
        // Fenêtre de parade : 600 ms.
        const miss = window.setTimeout(() => {
          setIncoming(null);
          stateRef.current.missed += 1;
          setMissed((m) => m + 1);
        }, 600);
        timers.current.push(miss);
      }, 800 + i * GAP);
      timers.current.push(t);
    }
    const end = window.setTimeout(() => {
      setIncoming(null);
      setPhase("done");
    }, 800 + TOTAL * GAP + 200);
    timers.current.push(end);
  };

  const parry = () => {
    if (phase !== "playing" || !incoming) return;
    setIncoming(null);
    stateRef.current.blocks += 1;
    setBlocks((b) => b + 1);
  };

  const report = () => {
    if (phase === "done" && result === null) {
      const { blocks: b, missed: m } = stateRef.current;
      const r = game.actions.finishMiniGame("parade", b, m);
      setResult(
        `${b} parades sur ${b + m} frappes : +${r?.exp ?? 0} exp, +${r?.ryo ?? 0} ryō${r?.isRecord ? " — record !" : ""}`
      );
    }
  };

  const def = MINI_GAMES[3];
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-baseline justify-between">
        <h4 className="font-semibold">{def.name}</h4>
        <span className="text-xs text-slate-400">
          {blocks} bloquées · {missed} manquées
        </span>
      </div>
      <p className="mt-1 text-xs text-slate-400">{def.description}</p>
      <div
        onClick={parry}
        className={
          "relative mt-3 h-40 w-full overflow-hidden rounded-xl border border-slate-700 bg-[radial-gradient(ellipse_at_50%_40%,#1e293b,#0f172a)] " +
          (phase === "playing" ? "cursor-crosshair" : "")
        }
      >
        {phase === "playing" &&
          (incoming ? (
            <span
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 text-3xl animate-pop"
              style={{ left: `${incoming.x}%` }}
            >
              ⚔️
            </span>
          ) : (
            <span className="absolute inset-0 flex items-center justify-center text-sm text-slate-500 animate-fade-in">
              Restez prêt…
            </span>
          ))}
        {phase !== "playing" && (
          <button
            onClick={phase === "idle" ? start : report}
            className="absolute inset-0 flex items-center justify-center text-sm font-medium text-slate-300 hover:bg-slate-800/40 transition-colors"
          >
            {phase === "idle" ? "Commencer" : "Compter les points"}
          </button>
        )}
      </div>
      {result && <p className="mt-2 text-xs text-amber-300 animate-fade-in">{result}</p>}
    </div>
  );
}

// --- Pont de corde -----------------------------------------------------------

const PONT_ZONE = { min: 42, max: 58 };

function MiniGamePont({ game }: { game: UseGameProgress }) {
  const [phase, setPhase] = useState<"idle" | "playing" | "done">("idle");
  const [pos, setPos] = useState(0);
  const [round, setRound] = useState(0);
  const [hits, setHits] = useState(0);
  const [result, setResult] = useState<string | null>(null);
  const timer = useRef<number | null>(null);
  const posRef = useRef(0);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearInterval(timer.current);
    },
    []
  );

  const start = () => {
    setPhase("playing");
    setRound(0);
    setHits(0);
    setResult(null);
    setPos(0);
    posRef.current = 0;
    let p = 0;
    let d = 1;
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = window.setInterval(() => {
      p += d * 1.6;
      if (p >= 100) {
        p = 100;
        d = -1;
      }
      if (p <= 0) {
        p = 0;
        d = 1;
      }
      posRef.current = p;
      setPos(p);
    }, 16);
  };

  const release = () => {
    if (phase !== "playing") return;
    const p = posRef.current;
    const ok = p >= PONT_ZONE.min && p <= PONT_ZONE.max;
    const newHits = hits + (ok ? 1 : 0);
    const newRound = round + 1;
    setHits(newHits);
    setRound(newRound);
    if (newRound >= PONT_ROUNDS) {
      if (timer.current !== null) window.clearInterval(timer.current);
      setPhase("done");
      const r = game.actions.finishMiniGame("pont", newHits, PONT_ROUNDS);
      setResult(
        r
          ? `${newHits}/${PONT_ROUNDS} dans la zone · +${formatNumber(r.exp)} exp, +${formatNumber(r.ryo)} ryō${r.isRecord ? " · NOUVEAU RECORD" : ""}`
          : "Partie terminée."
      );
    }
  };

  const def = MINI_GAMES.find((m) => m.id === "pont") ?? MINI_GAMES[4];
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-baseline justify-between">
        <h4 className="font-semibold">{def.name}</h4>
        <span className="text-[11px] text-slate-500">
          Record : {game.save.miniGames.pont !== undefined ? `${game.save.miniGames.pont}/${PONT_ROUNDS}` : "—"}
        </span>
      </div>
      <p className="mt-1 text-xs text-slate-400">{def.description}</p>
      <div className="relative mt-3 h-8 w-full overflow-hidden rounded-full bg-slate-800 ring-1 ring-slate-700">
        <div
          className="absolute inset-y-0 bg-emerald-500/40"
          style={{ left: `${PONT_ZONE.min}%`, width: `${PONT_ZONE.max - PONT_ZONE.min}%` }}
        />
        <div
          className="absolute top-1/2 h-6 w-2 -translate-y-1/2 -translate-x-1/2 rounded bg-amber-400 transition-none"
          style={{ left: `${pos}%` }}
        />
      </div>
      <div className="mt-2 flex items-center justify-between">
        <span className="text-[11px] text-slate-500">
          {phase === "playing" ? `Essai ${Math.min(round + 1, PONT_ROUNDS)}/${PONT_ROUNDS} · ${hits} réussi(s)` : "5 essais, zone verte au centre"}
        </span>
        <button
          onClick={phase === "playing" ? release : start}
          className={
            "rounded-lg px-4 py-1.5 text-xs font-semibold transition-colors " +
            (phase === "playing"
              ? "bg-emerald-600 text-white hover:bg-emerald-500"
              : "bg-amber-500 text-slate-950 hover:bg-amber-400")
          }
        >
          {phase === "playing" ? "Lâcher !" : phase === "done" ? "Rejouer" : "Commencer"}
        </button>
      </div>
      {result && <p className="mt-2 text-xs text-amber-300 animate-fade-in">{result}</p>}
    </div>
  );
}

// --- Énigme du Sage -----------------------------------------------------------

function MiniGameEnigme({ game }: { game: UseGameProgress }) {
  const [phase, setPhase] = useState<"idle" | "playing" | "done">("idle");
  const [questions, setQuestions] = useState<EnigmeQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const start = () => {
    const shuffled = [...ENIGME_POOL].sort(() => Math.random() - 0.5).slice(0, ENIGME_ROUNDS);
    setQuestions(shuffled);
    setIndex(0);
    setCorrect(0);
    setPicked(null);
    setResult(null);
    setPhase("playing");
  };

  const answer = (i: number) => {
    if (picked !== null || phase !== "playing" || questions.length === 0) return;
    setPicked(i);
    const ok = i === questions[index].correct;
    const newCorrect = correct + (ok ? 1 : 0);
    window.setTimeout(() => {
      const next = index + 1;
      if (next >= questions.length) {
        setPhase("done");
        const r = game.actions.finishMiniGame("enigme", newCorrect, questions.length);
        setResult(
          r
            ? `${newCorrect}/${questions.length} bonnes réponses · +${formatNumber(r.exp)} exp, +${formatNumber(r.ryo)} ryō${r.isRecord ? " · NOUVEAU RECORD" : ""}`
            : "Partie terminée."
        );
      } else {
        setIndex(next);
        setPicked(null);
        setCorrect(newCorrect);
      }
    }, 700);
  };

  const def = MINI_GAMES.find((m) => m.id === "enigme") ?? MINI_GAMES[5];
  const q = questions[index];
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-baseline justify-between">
        <h4 className="font-semibold">{def.name}</h4>
        <span className="text-[11px] text-slate-500">
          Record :{" "}
          {game.save.miniGames.enigme !== undefined
            ? `${game.save.miniGames.enigme}/${ENIGME_ROUNDS}`
            : "—"}
        </span>
      </div>
      <p className="mt-1 text-xs text-slate-400">{def.description}</p>
      {phase === "playing" && q ? (
        <div className="mt-3">
          <p className="text-xs text-slate-500">
            Question {index + 1}/{questions.length} · {correct} bonne(s)
          </p>
          <p className="mt-1 text-sm font-medium">{q.q}</p>
          <div className="mt-2 grid gap-1.5">
            {q.answers.map((a, i) => {
              const isPicked = picked === i;
              const isCorrect = picked !== null && i === q.correct;
              return (
                <button
                  key={i}
                  onClick={() => answer(i)}
                  disabled={picked !== null}
                  className={
                    "rounded-lg px-3 py-1.5 text-left text-xs transition-colors " +
                    (isCorrect
                      ? "bg-emerald-600/70 text-white"
                      : isPicked
                        ? "bg-rose-600/70 text-white"
                        : "bg-slate-800 hover:bg-slate-700")
                  }
                >
                  {a}
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="mt-3 flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            {ENIGME_ROUNDS} questions tirées au sort dans la banque du Sage
          </span>
          <button
            onClick={start}
            className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
          >
            {phase === "done" ? "Rejouer" : "Commencer"}
          </button>
        </div>
      )}
      {result && <p className="mt-2 text-xs text-amber-300 animate-fade-in">{result}</p>}
    </div>
  );
}

export type { MiniGameId };
