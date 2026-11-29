import { useState } from 'react';
import { Badge } from '../../components/ui/Badge.jsx';
import {
  CheckIcon,
  CloseIcon,
  CricketBallIcon,
  MinusIcon,
  ReplayIcon,
} from '../../components/ui/Icons.jsx';
import { ARCHIVE_MOCK_ITEMS } from './archiveMock.js';

function StatusBadge({ status, label }) {
  if (status === 'solved') {
    return (
      <Badge tone="success" icon={<CheckIcon className="w-3 h-3" />}>
        {label}
      </Badge>
    );
  }
  if (status === 'lost') {
    return (
      <Badge tone="error" icon={<CloseIcon className="w-3 h-3" />}>
        {label}
      </Badge>
    );
  }
  return (
    <Badge tone="neutral" icon={<MinusIcon className="w-3 h-3" />}>
      {label}
    </Badge>
  );
}

export function ArchiveView({ onAnnounce }) {
  const [showEmptyPreview, setShowEmptyPreview] = useState(false);

  function handleComingSoon(actionName, challengeNumber) {
    onAnnounce({
      tone: 'info',
      text: `Coming in Phase 6: "${actionName}" for Challenge #${challengeNumber} will connect to the archive API.`,
    });
  }

  return (
    <section aria-labelledby="archive-heading" className="dc-surface p-3.5 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div>
          <h2 id="archive-heading" className="text-base font-semibold tracking-tight m-0">
            Past Challenges
          </h2>
          <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--dc-text-muted)' }}>
            Mock archive preview · practice mode does not affect streaks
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
          {showEmptyPreview ? 'Show sample list' : 'Preview empty state'}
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
          <p className="text-xs font-medium m-0">No past challenges yet (Empty State Preview)</p>
          <p className="text-xs m-0 max-w-xs" style={{ color: 'var(--dc-text-muted)' }}>
            Completed daily puzzles appear here after their challenge date ends in IST.
          </p>
        </div>
      ) : (
        <ul className="list-none m-0 p-0 flex flex-col gap-2">
          {ARCHIVE_MOCK_ITEMS.map((item) => (
            <li
              key={item.challengeNumber}
              className="rounded-lg border p-3 flex flex-col gap-2"
              style={{
                backgroundColor: 'var(--dc-bg-surface-elevated)',
                borderColor: 'var(--dc-border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="tabular-nums text-xs font-semibold"
                    style={{ color: 'var(--dc-accent-text)' }}
                  >
                    #{item.challengeNumber}
                  </span>
                  <span className="tabular-nums text-xs" style={{ color: 'var(--dc-text-muted)' }}>
                    {item.challengeDate}
                  </span>
                </div>
                <StatusBadge status={item.status} label={item.attemptsLabel} />
              </div>

              <div className="min-w-0">
                <p className="text-sm font-medium m-0 truncate">{item.playerPlaceholder}</p>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--dc-text-secondary)' }}>
                  {item.meta}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleComingSoon('View details', item.challengeNumber)}
                  className="px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--dc-bg-surface)',
                    borderColor: 'var(--dc-border-strong)',
                    color: 'var(--dc-text-primary)',
                  }}
                >
                  View details
                </button>
                <button
                  type="button"
                  onClick={() => handleComingSoon('Replay in practice', item.challengeNumber)}
                  className="px-2.5 py-1.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--dc-accent-soft)',
                    borderColor: 'var(--dc-border-pitch)',
                    color: 'var(--dc-accent-text)',
                  }}
                >
                  <ReplayIcon className="w-3.5 h-3.5" />
                  <span>Replay in practice</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
