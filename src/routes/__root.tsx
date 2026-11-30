import { createRootRoute, Outlet } from "@tanstack/react-router";

function ShurikenLogo() {
  return (
    <svg viewBox="0 0 32 32" className="h-7 w-7 animate-float" aria-hidden="true">
      <defs>
        <linearGradient id="shuriken-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbbf24" />
          <stop offset="1" stopColor="#f97316" />
        </linearGradient>
      </defs>
      <g fill="url(#shuriken-g)">
        <path d="M16 2 L19 13 L16 16 L13 13 Z" />
        <path d="M16 2 L19 13 L16 16 L13 13 Z" transform="rotate(60 16 16)" />
        <path d="M16 2 L19 13 L16 16 L13 13 Z" transform="rotate(120 16 16)" />
        <path d="M16 2 L19 13 L16 16 L13 13 Z" transform="rotate(180 16 16)" />
        <path d="M16 2 L19 13 L16 16 L13 13 Z" transform="rotate(240 16 16)" />
        <path d="M16 2 L19 13 L16 16 L13 13 Z" transform="rotate(300 16 16)" />
      </g>
      <circle cx="16" cy="16" r="3.2" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.4" />
    </svg>
  );
}

function RootLayout() {
  return (
    <div className="min-h-screen text-slate-100">
      <header className="sticky top-0 z-20 border-b border-amber-500/15 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <span className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <ShurikenLogo />
            <span>
              Shinobi{" "}
              <span className="bg-gradient-to-r from-amber-300 via-orange-400 to-amber-300 bg-clip-text text-transparent">
                Idle Chronicles
              </span>
            </span>
          </span>
          <span className="hidden text-xs text-slate-400 sm:inline">🥷 Jeu idle RPG — Village caché</span>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-4 pb-10">
        <Outlet />
      </main>
      <footer className="border-t border-slate-800/80 py-4">
        <p className="mx-auto max-w-5xl px-4 text-center text-[11px] text-slate-500">
          Shinobi Idle Chronicles — progressez même hors-ligne (gains plafonnés à 8 h).
        </p>
      </footer>
    </div>
  );
}

export const Route = createRootRoute({
  component: RootLayout,
});
