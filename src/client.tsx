import { createStartClient, hydrate } from "@tanstack/start/client";
import { router } from "./router.tsx";
import "./styles.css";

// Client TanStack Start : monté sur l'élément #root (SSR/Edge hydraté).
const start = createStartClient({ router });
hydrate(start);
