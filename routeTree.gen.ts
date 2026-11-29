/* Fichier généré par le plugin TanStack Start (routes/*.tsx -> routeTree).
   Version minimale commitée pour la résolution TypeScript ; l'outil de
   génération la remplace automatiquement au premier `vite dev` / `vite build`. */

import { Route as rootRoute } from "./routes/__root.tsx";
import { Route as IndexRoute } from "./routes/index.tsx";

declare module "@tanstack/react-router" {
  interface FileRoutesByPath {
    "/": {
      preloaderRoute: typeof IndexRoute;
      parentRoute: typeof rootRoute;
    };
  }
}

export const routeTree = rootRoute.addChildren([IndexRoute]);
