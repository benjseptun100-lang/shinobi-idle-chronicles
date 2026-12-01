import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./styles.css";

// Point d'entrée SPA : montage sur l'élément #root d'index.html.
createRoot(document.getElementById("root") as HTMLElement).render(<App />);
