import { useState } from 'react';
import { Badge } from '../../components/ui/Badge.jsx';
import { CricketBallIcon } from '../../components/ui/Icons.jsx';
import { STATS_MOCK_PREVIEW } from './statsMock.js';

export function StatsView() {
  const [showEmptyPreview, setShowEmptyPreview] = useState(false);
  const stats = STATS_MOCK_PREVIEW;
  const maxDistCount = Math.max(...stats.distribution.map((d) => d.count), 1);

  const summaryTiles = [
    { label: 'Played', value: stats.played },
    { label: 'Solved', value: stats.solved },
    { label: 'Win %', value: `${stats.winPercentage}%` },
    { label: 'Current Streak', value: stats.currentStreak },
    { label: 'Best Streak', value: stats.bestStreak },
  ];

  return (
    <section aria-labelledby="stats-heading" className="dc-surface p-3.5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 id="stats-heading" className="text-base font-semibold tracking-tight m-0">
              Daily Scorecard
            </h2>
            <Badge tone="warning">Preview / Mock</Badge>
          </div>
          <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--dc-text-muted)' }}>
            Sample statistics only — local storage persistence arrives in Phase 7
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowEmptyPreview((prev) => !prev)}
          aria-pressed={showEmptyPreview}
          className="px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer"
          style={{
            backgroundColor: 'var(--dc-bg-surface-inset)',
            borderColor: 'var(--dc-border-subtle)',
            color: 'var(--dc-text-secondary)',
          }}
        >
          {showEmptyPreview ? 'Show sample stats' : 'Preview empty state'}
        </button>
      </div>

      {showEmptyPreview ? (
        <div
          className="rounded-lg border border-dashed p-5 text-center flex flex-col items-center gap-2"
          style={{
            backgroundColor: 'var(--dc-bg-surface-inset)',
            borderColor: 'var(--dc-border-subtle)',
          }}
        >
          <CricketBallIcon className="w-5 h-5" />
          <p className="text-xs font-medium m-0">No completed daily challenges yet</p>
          <p className="text-xs m-0 max-w-xs" style={{ color: 'var(--dc-text-muted)' }}>
            Empty state preview: complete your first daily challenge to start tracking streaks and guess distribution.
          </p>
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-2 m-0">
            {summaryTiles.map((tile) => (
              <div
                key={tile.label}
                className="rounded-lg border p-2.5 flex flex-col gap-0.5"
                style={{
                  backgroundColor: 'var(--dc-bg-surface-elevated)',
                  borderColor: 'var(--dc-border-subtle)',
                }}
              >
                <dt className="text-[11px]" style={{ color: 'var(--dc-text-muted)' }}>
                  {tile.label}
                </dt>
                <dd className="text-lg font-semibold tabular-nums m-0">
                  {tile.value}
                </dd>
              </div>
            ))}
          </dl>

          <div
            className="pt-2.5 border-t flex flex-col gap-2"
            style={{ borderColor: 'var(--dc-border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold m-0">Guess Distribution (Mock)</h3>
              <span className="text-[11px]" style={{ color: 'var(--dc-text-muted)' }}>
                Official daily solves
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              {stats.distribution.map((row) => {
                const widthPercent = Math.max(12, Math.round((row.count / maxDistCount) * 100));
                return (
                  <div key={row.attempts} className="flex items-center gap-2 text-xs">
                    <span
                      className="w-16 shrink-0 tabular-nums"
                      style={{ color: 'var(--dc-text-secondary)' }}
                    >
                      {row.attempts} {row.attempts === 1 ? 'guess' : 'guesses'}
                    </span>
                    <div
                      className="flex-1 h-5 rounded overflow-hidden border flex items-center"
                      style={{
                        backgroundColor: 'var(--dc-bg-surface-inset)',
                        borderColor: 'var(--dc-border-subtle)',
                      }}
                    >
                      <div
                        className="h-full px-2 flex items-center justify-end text-[11px] font-semibold tabular-nums"
                        style={{
                          width: `${widthPercent}%`,
                          backgroundColor: 'var(--dc-accent-soft)',
                          color: 'var(--dc-accent-text)',
                          borderRight: '2px solid var(--dc-accent)',
                        }}
                      >
                        {row.count}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </section>
  );
}
