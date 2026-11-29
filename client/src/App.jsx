export default function App() {
  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between p-4">
      <header className="flex items-center gap-3 pb-3 border-b border-zinc-800/80">
        <div
          className="w-9 h-9 rounded-lg bg-emerald-950/90 border border-emerald-700/50 flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <svg
            viewBox="0 0 24 24"
            className="w-5 h-5 text-emerald-400"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="8" />
            <path d="M8.5 5.2c1.8 2.2 2.7 4.5 2.7 6.8s-.9 4.6-2.7 6.8" />
            <path d="M15.5 5.2c-1.8 2.2-2.7 4.5-2.7 6.8s.9 4.6 2.7 6.8" />
          </svg>
        </div>
        <div className="min-w-0">
          <h1 className="text-base font-semibold tracking-tight text-zinc-50 leading-tight">
            Daily Cricket
          </h1>
          <p className="text-xs text-emerald-400/90">Chrome Side Panel</p>
        </div>
      </header>

      <section className="my-auto py-8">
        <div className="rounded-xl bg-zinc-900/90 border border-zinc-800 p-4 space-y-2.5">
          <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-400">
            <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
            <span>Phase 0 Complete</span>
          </div>
          <h2 className="text-sm font-medium text-zinc-100">
            Extension foundation is ready
          </h2>
          <p className="text-xs leading-relaxed text-zinc-400">
            One cricketer. Three clues. A new daily cricket challenge.
          </p>
        </div>
      </section>

      <footer className="pt-3 border-t border-zinc-800/80 flex items-center justify-between text-[11px] text-zinc-500">
        <span>Manifest V3</span>
        <span>v0.1.0</span>
      </footer>
    </main>
  );
}
