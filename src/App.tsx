import { useEffect, useState } from "react";
import RpgWorld from "./components/rpg-world.tsx";
import NinjaHub from "./components/ninja-hub.tsx";
import Market from "./components/market.tsx";
import CombatArena from "./components/combat-arena.tsx";
import LeaderboardPanel from "./components/leaderboard-panel.tsx";
import { useGameProgress } from "./hooks/use-game-progress.ts";
import CareerStats from "./components/career-stats.tsx";
import EventsPanel from "./components/events-panel.tsx";
import { ART } from "./assets/art.ts";
import { setSfxEnabled, sfxEnabled } from "./lib/sfx.ts";
import {
  primeAmbientAudio,
  resumeAmbientIfEnabled,
  setAmbientZone,
  stopAmbient,
} from "./lib/ambient.ts";
import {
  applyTheme,
  getThemePref,
  nextThemePref,
  setThemePref,
  type ThemePref,
} from "./lib/theme.ts";
import {
  decryptSaveText,
  downloadSaveFile,
  encryptSaveText,
  MIN_PASSWORD_LENGTH,
  readSaveFile,
} from "./lib/save-file.ts";
import { serialize } from "./lib/game-save.ts";
import {
  checkEventReminders,
  notifEnabled,
  notifPermission,
  requestNotifPermission,
  sendLocalNotification,
  setNotifEnabled,
} from "./lib/notifications.ts";
import {
  createVipCheckout,
  isVipActive,
  VIP_PLAN,
  type CheckoutConfig,
} from "./lib/payments.ts";

function GamePage() {
  const game = useGameProgress();
  const [tab, setTab] = useState<
    "village" | "evenements" | "missions" | "hub" | "echoppe" | "classement" | "vip" | "sauvegarde"
  >("village");
  const [vipBusy, setVipBusy] = useState(false);
  const [vipError, setVipError] = useState<string | null>(null);
  const [exportCode, setExportCode] = useState<string | null>(null);
  const [importCode, setImportCode] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [importDone, setImportDone] = useState(false);
  const [trialEngaged, setTrialEngaged] = useState(false);
  const [filePassword, setFilePassword] = useState("");
  const [fileBusy, setFileBusy] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileNotice, setFileNotice] = useState<string | null>(null);
  const [fileToImport, setFileToImport] = useState<{ name?: string; text(): Promise<string> } | null>(null);
  const vip = isVipActive(game.save.vip);

  // Retour du tunnel de paiement : activation côté client après confirmation
  // serveur (en production, le webhook /api/webhook fait foi ; ici le retour
  // de session démo active l'abonnement localement).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("vip") === "success" && !vip) {
      game.actions.setVip(true);
    }
    if (params.get("vip")) {
      window.history.replaceState({}, "", "/");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Musique d'ambiance par zone : village, missions, épreuves du Kage.
  useEffect(() => {
    setAmbientZone(tab === "missions" ? (trialEngaged ? "epreuves" : "missions") : "village");
  }, [tab, trialEngaged]);

  const startCheckout = async () => {
    setVipBusy(true);
    setVipError(null);
    try {
      const config: CheckoutConfig = {
        endpoint: "/api/checkout",
        successUrl: "/?vip=success",
        cancelUrl: "/?vip=cancel",
      };
      const session = await createVipCheckout(config);
      window.location.assign(session.url);
    } catch (e) {
      setVipError(
        e instanceof Error
          ? e.message
          : "Le tunnel de paiement est momentanément indisponible."
      );
      setVipBusy(false);
    }
  };

  return (
    <div>
      {/* Bannière : L'Ombre contre le monde shinobi */}
      <section className="mb-4 overflow-hidden rounded-2xl border border-slate-800">
        <img
          src={ART.banner}
          alt="L'Ombre contre le monde shinobi"
          className="h-40 w-full object-cover sm:h-56"
        />
      </section>
      {game.convergenceNotice && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-fuchsia-500/30 bg-fuchsia-500/10 px-4 py-3 text-sm animate-fade-in">
        <span>
          🌑 <span className="font-semibold text-fuchsia-300">Convergence du Dernier Jour.</span>{" "}
          {game.convergenceNotice}
        </span>
        <button
          onClick={() => game.actions.dismissConvergenceNotice()}
          className="shrink-0 rounded-lg px-2 py-1 text-xs text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200"
        >
          Fermer
        </button>
      </div>
      )}
      {game.idleReport && (game.idleReport.exp > 0 || game.idleReport.ryo > 0) && (
        <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm animate-fade-in">
          Bienvenue, {game.save.player.pseudo}. Pendant votre absence, vous avez gagné{" "}
          <span className="font-semibold text-amber-300">{game.idleReport.exp} exp</span> et{" "}
          <span className="font-semibold text-amber-300">{game.idleReport.ryo} ryō</span>.
        </div>
      )}

      <nav className="mb-4 flex gap-2">
        {(
          [
            ["village", "Village"],
            ["evenements", "Événements"],
            ["missions", "Missions"],
            ["hub", "Hub Ninja"],
            ["echoppe", "Échoppe"],
            ["classement", "Classement"],
            ["vip", "VIP"],
            ["sauvegarde", "Sauvegarde"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={
              "rounded-lg px-4 py-2 text-sm font-medium transition-colors " +
              (tab === id
                ? "bg-amber-500 text-slate-950"
                : "bg-slate-800 text-slate-300 hover:bg-slate-700")
            }
          >
            {label}
            {id === "vip" && vip && (
              <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-emerald-400 align-middle" title="VIP actif" />
            )}
          </button>
        ))}
      </nav>

      {tab === "village" && <RpgWorld game={game} />}
      {tab === "evenements" && <EventsPanel game={game} />}
      {tab === "missions" && <CombatArena game={game} onTrialEngaged={setTrialEngaged} />}
      {tab === "hub" && <NinjaHub game={game} />}
      {tab === "echoppe" && <Market game={game} />}
      {tab === "classement" && <LeaderboardPanel game={game} />}
      {tab === "vip" && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="text-xl font-semibold">Passe Shinobi VIP</h2>
          <p className="mt-2 text-sm text-slate-400">
            {VIP_PLAN.label} : {VIP_PLAN.price.toFixed(2).replace(".", ",")} €/{VIP_PLAN.interval === "month" ? "mois" : VIP_PLAN.interval}.
          </p>
          <ul className="mt-4 space-y-2 text-sm">
            <li>• Coffre VIP mensuel : 1 000 pièces de marché (créditées en ryō).</li>
            <li>• Miroir des Anciens : invocation quotidienne bonus.</li>
            <li>• Badge VIP sur votre profil et dans votre guilde.</li>
            <li>• +10 % de gains hors-ligne.</li>
          </ul>
          {vip && (
            <button
              onClick={() => {
                if (!game.actions.openChest()) {
                  window.alert("Le coffre VIP du mois a déjà été ouvert.");
                }
              }}
              className="mt-6 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold hover:bg-emerald-500 transition-colors"
            >
              Ouvrir le coffre du mois
            </button>
          )}
          <button
            onClick={vip ? () => game.actions.setVip(false) : startCheckout}
            disabled={vipBusy}
            className={
              "mt-6 ml-2 rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors " +
              (vip
                ? "bg-slate-700 text-slate-300 hover:bg-slate-600"
                : "bg-amber-500 text-slate-950 hover:bg-amber-400") +
              (vipBusy ? " opacity-60" : "")
            }
          >
            {vipBusy ? "Redirection…" : vip ? "Annuler mon abonnement" : "S'abonner"}
          </button>
          {vipError && (
            <p className="mt-3 text-sm text-rose-400 animate-fade-in">{vipError}</p>
          )}
          {vip && (
            <p className="mt-3 text-xs text-slate-500">
              Abonnement actif. En mode démo, l'annulation est immédiate ; en production, elle suit la confirmation du prestataire (webhook `/api/webhook`).
            </p>
          )}
        </section>
      )}
      {tab === "sauvegarde" && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <h2 className="text-xl font-semibold">Sauvegarde et transfert</h2>
          <p className="mt-2 text-sm text-slate-400">
            Votre progression vit dans ce navigateur. Générez un code de
            transfert pour la conserver ou la déplacer sur un autre appareil.
          </p>

          <CareerStats game={game} />

          <h3 className="mt-6 text-sm font-semibold uppercase tracking-wide text-slate-400">
            Exporter
          </h3>
          {exportCode === null ? (
            <button
              onClick={() => setExportCode(game.actions.exportSave())}
              className="mt-3 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400"
            >
              Générer mon code de transfert
            </button>
          ) : (
            <div className="mt-3">
              <textarea
                readOnly
                value={exportCode}
                rows={4}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-300"
              />
              <div className="mt-2 flex gap-2">
                <button
                  onClick={() => {
                    void navigator.clipboard
                      ?.writeText(exportCode)
                      .then(() => window.alert("Code copié dans le presse-papiers."))
                      .catch(() => window.alert("Copie impossible : sélectionnez le code manuellement."));
                  }}
                  className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-600"
                >
                  Copier le code
                </button>
                <button
                  onClick={() => setExportCode(null)}
                  className="rounded-lg px-4 py-2 text-sm text-slate-400 hover:text-slate-200"
                >
                  Masquer
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Conservez ce code précieusement : il restaure toute votre progression.
              </p>
            </div>
          )}

          <h3 className="mt-8 text-sm font-semibold uppercase tracking-wide text-slate-400">
            Importer
          </h3>
          <textarea
            value={importCode}
            onChange={(e) => {
              setImportCode(e.target.value);
              setImportError(null);
              setImportDone(false);
            }}
            rows={4}
            placeholder="Collez ici un code de transfert SIC1.…"
            className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-300 placeholder:text-slate-600"
          />
          <button
            onClick={() => {
              const result = game.actions.importSave(importCode);
              if (result.ok) {
                setImportDone(true);
                setImportError(null);
                setImportCode("");
              } else {
                setImportDone(false);
                setImportError(result.error ?? "Code refusé.");
              }
            }}
            disabled={importCode.trim().length === 0}
            className={
              "mt-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold transition-colors hover:bg-emerald-500" +
              (importCode.trim().length === 0 ? " opacity-50" : "")
            }
          >
            Restaurer cette sauvegarde
          </button>
          {importDone && (
            <p className="mt-3 text-sm text-emerald-400 animate-fade-in">
              Sauvegarde restaurée. Bienvenue, {game.save.player.pseudo}.
            </p>
          )}
          {importError && (
            <p className="mt-3 text-sm text-rose-400 animate-fade-in">{importError}</p>
          )}

          <h3 className="mt-8 text-sm font-semibold uppercase tracking-wide text-slate-400">
            Fichier de sauvegarde chiffré
          </h3>
          <p className="mt-2 text-xs text-slate-500">
            Exportez votre progression dans un fichier protégé par mot de passe
            (chiffrement AES-GCM, clé dérivée par PBKDF2). Complément du code de
            transfert : le fichier se restaure sur n'importe quel appareil.
          </p>
          <input
            type="password"
            value={filePassword}
            onChange={(e) => {
              setFilePassword(e.target.value);
              setFileError(null);
              setFileNotice(null);
            }}
            placeholder={`Mot de passe (${MIN_PASSWORD_LENGTH} caractères minimum)`}
            className="mt-3 w-full max-w-xs rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-300 placeholder:text-slate-600"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              onClick={async () => {
                setFileBusy(true);
                setFileError(null);
                setFileNotice(null);
                try {
                  const payload = await encryptSaveText(serialize(game.save), filePassword);
                  downloadSaveFile(payload);
                  setFileNotice("Fichier de sauvegarde téléchargé. Conservez-le avec son mot de passe.");
                } catch (e) {
                  setFileError(e instanceof Error ? e.message : "Export impossible.");
                } finally {
                  setFileBusy(false);
                }
              }}
              disabled={fileBusy || filePassword.length < MIN_PASSWORD_LENGTH}
              className={
                "rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400" +
                (fileBusy || filePassword.length < MIN_PASSWORD_LENGTH ? " opacity-50" : "")
              }
            >
              {fileBusy ? "Chiffrement…" : "Télécharger mon fichier"}
            </button>
            <label className="cursor-pointer rounded-lg bg-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-600">
              Choisir un fichier…
              <input
                type="file"
                accept=".sic,.txt"
                className="hidden"
                onChange={(e) => {
                  setFileToImport(e.currentTarget.files?.[0] ?? null);
                  setFileError(null);
                  setFileNotice(null);
                }}
              />
            </label>
            {fileToImport !== null && (
              <span className="text-xs text-slate-400">{fileToImport.name ?? "fichier choisi"}</span>
            )}
            <button
              onClick={async () => {
                if (fileToImport === null) return;
                setFileBusy(true);
                setFileError(null);
                setFileNotice(null);
                try {
                  const payload = await readSaveFile(fileToImport);
                  const json = await decryptSaveText(payload, filePassword);
                  const result = game.actions.importSaveText(json);
                  if (result.ok) {
                    setFileNotice(`Sauvegarde du fichier restaurée. Bienvenue, ${game.save.player.pseudo}.`);
                  } else {
                    setFileError(result.error ?? "Import impossible.");
                  }
                } catch (e) {
                  setFileError(e instanceof Error ? e.message : "Import impossible.");
                } finally {
                  setFileBusy(false);
                }
              }}
              disabled={fileBusy || fileToImport === null || filePassword.length < MIN_PASSWORD_LENGTH}
              className={
                "rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-emerald-500" +
                (fileBusy || fileToImport === null || filePassword.length < MIN_PASSWORD_LENGTH ? " opacity-50" : "")
              }
            >
              Restaurer ce fichier
            </button>
          </div>
          {fileNotice && (
            <p className="mt-3 text-sm text-emerald-400 animate-fade-in">{fileNotice}</p>
          )}
          {fileError && (
            <p className="mt-3 text-sm text-rose-400 animate-fade-in">{fileError}</p>
          )}

          <h3 className="mt-8 text-sm font-semibold uppercase tracking-wide text-rose-400">
            Zone de danger
          </h3>
          <p className="mt-2 text-xs text-slate-500">
            Efface la progression de ce navigateur. Générez un code de transfert
            avant de recommencer.
          </p>
          <button
            onClick={() => {
              if (window.confirm("Effacer votre progression et repartir de zéro ?")) {
                game.actions.reset();
                setExportCode(null);
              }
            }}
            className="mt-3 rounded-lg bg-rose-600/80 px-5 py-2.5 text-sm font-semibold transition-colors hover:bg-rose-500"
          >
            Recommencer une nouvelle partie
          </button>
        </section>
      )}
    </div>
  );
}

export default function App() {
  const [sfxOn, setSfxOn] = useState(sfxEnabled());
  const [notifOn, setNotifOn] = useState(notifEnabled());
  const [notifPerm, setNotifPerm] = useState(notifPermission());
  const [themePref, setThemePrefState] = useState<ThemePref>(getThemePref());

  // Geste utilisateur unique : débloque le contexte audio (politique d'autoplay).
  useEffect(() => {
    const prime = () => primeAmbientAudio();
    window.addEventListener("pointerdown", prime, { once: true });
    return () => window.removeEventListener("pointerdown", prime);
  }, []);

  // Thème : application immédiate, puis suivi du système en mode auto.
  useEffect(() => {
    applyTheme(themePref);
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (themePref === "auto") applyTheme("auto");
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [themePref]);

  // Rappels locaux : contrôle immédiat puis toutes les 60 secondes.
  useEffect(() => {
    checkEventReminders();
    const id = window.setInterval(checkEventReminders, 60_000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <img
              src={ART.hero}
              alt=""
              className="h-9 w-9 rounded-full border border-amber-500/40 object-cover"
            />
            <span className="text-lg font-semibold tracking-tight">
              Shinobi <span className="text-amber-400">Idle Chronicles</span>
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400">L'Ombre contre le monde shinobi</span>
            <button
              type="button"
              onClick={() => {
                const pref = nextThemePref(themePref);
                setThemePref(pref);
                setThemePrefState(pref);
                applyTheme(pref);
              }}
              className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-sm text-slate-300 transition-colors hover:border-amber-500/60 hover:text-amber-300"
              aria-label={
                themePref === "auto"
                  ? "Thème automatique (système)"
                  : themePref === "light"
                    ? "Thème clair"
                    : "Thème sombre"
              }
              title={
                themePref === "auto"
                  ? "Thème automatique : suit la préférence du système"
                  : themePref === "light"
                    ? "Thème clair activé"
                    : "Thème sombre activé"
              }
            >
              {themePref === "auto" ? "🌗" : themePref === "light" ? "☀️" : "🌙"}
            </button>
            <button
              type="button"
              onClick={async () => {
                if (notifOn) {
                  setNotifEnabled(false);
                  setNotifOn(false);
                  return;
                }
                const perm = await requestNotifPermission();
                setNotifPerm(perm);
                if (perm !== "granted") return;
                setNotifEnabled(true);
                setNotifOn(true);
                sendLocalNotification(
                  "Rappels activés",
                  "Vous serez averti du changement d'événement hebdomadaire et de la Convergence du Dernier Jour."
                );
              }}
              className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-sm text-slate-300 transition-colors hover:border-amber-500/60 hover:text-amber-300"
              aria-label={notifOn ? "Couper les rappels d'événements" : "Activer les rappels d'événements"}
              title={
                notifOn
                  ? "Couper les rappels d'événements"
                  : notifPerm === "denied"
                    ? "Rappels bloqués par le navigateur"
                    : "Activer les rappels d'événements"
              }
            >
              {notifOn ? "🔔" : "🔕"}
            </button>
            <button
              type="button"
              onClick={() => {
                const next = !sfxOn;
                setSfxEnabled(next);
                setSfxOn(next);
                if (next) resumeAmbientIfEnabled();
                else stopAmbient();
              }}
              className="rounded-full border border-slate-700 bg-slate-900 px-3 py-1 text-sm text-slate-300 transition-colors hover:border-amber-500/60 hover:text-amber-300"
              aria-label={sfxOn ? "Couper le son" : "Activer le son"}
              title={sfxOn ? "Couper la musique et les effets" : "Activer la musique et les effets"}
            >
              {sfxOn ? "🔊" : "🔇"}
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-4">
        <GamePage />
      </main>
    </div>
  );
}

