import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./styles.css";

// Point d'entrée SPA : montage sur l'élément #root d'index.html.
createRoot(document.getElementById("root") as HTMLElement).render(<App />);

// Service worker (PWA) : jeu installable et jouable hors-ligne. Enregistré
// uniquement hors développement local, pour ne pas mettre en cache le
// serveur de dev. Un échec d'enregistrement est silencieux : le jeu reste
// jouable en ligne.
if (
  typeof navigator !== "undefined" &&
  "serviceWorker" in navigator &&
  !["localhost", "127.0.0.1"].includes(window.location.hostname)
) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  });
}
