import { Badge } from '../../components/ui/Badge.jsx';
import { CricketBallIcon } from '../../components/ui/Icons.jsx';

export function StatsView() {
  return (
    <section aria-labelledby="stats-heading" className="dc-surface p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 id="stats-heading" className="text-base font-semibold tracking-tight m-0">
          Daily Scorecard
        </h2>
        <Badge tone="neutral">Coming in Phase 7</Badge>
      </div>

      <div
        className="rounded-lg border border-dashed p-5 text-center flex flex-col items-center gap-2"
        style={{
          backgroundColor: 'var(--dc-bg-surface-inset)',
          borderColor: 'var(--dc-border-subtle)',
        }}
      >
        <span style={{ color: 'var(--dc-accent-text)' }}>
          <CricketBallIcon className="w-5 h-5" />
        </span>
        <p className="text-xs font-medium m-0">Streaks & Guess Distribution</p>
        <p className="text-xs m-0 max-w-xs leading-relaxed" style={{ color: 'var(--dc-text-muted)' }}>
          Played count, win rate, daily streaks, and attempt distribution will be computed from your local daily history in Phase 7.
        </p>
      </div>
    </section>
  );
}
