import { Badge } from '../ui/Badge.jsx';
import {
  AlertIcon,
  CheckIcon,
  CloseIcon,
  CricketBallIcon,
  InfoIcon,
  WifiOffIcon,
} from '../ui/Icons.jsx';

const NAV_ITEMS = [
  { id: 'today', label: 'Today' },
  { id: 'archive', label: 'Archive' },
  { id: 'stats', label: 'Stats' },
];

function StatusIndicator({ phase, isSyncing, hasError, sessionStatus }) {
  if (isSyncing || phase === 'loading') {
    return (
      <Badge tone="neutral">
        <span className="inline-flex items-center gap-1.5">
          <span className="dc-spinner" aria-hidden="true" />
          <span>Syncing</span>
        </span>
      </Badge>
    );
  }
  if (phase === 'config_error' || phase === 'error' || hasError) {
    return (
      <Badge tone="error" icon={<WifiOffIcon className="w-3 h-3" />}>
        Offline
      </Badge>
    );
  }
  if (phase === 'unavailable') {
    return (
      <Badge tone="warning" icon={<AlertIcon className="w-3 h-3" />}>
        Pending
      </Badge>
    );
  }
  if (sessionStatus === 'won') {
    return (
      <Badge tone="success" icon={<CheckIcon className="w-3 h-3" />}>
        Solved
      </Badge>
    );
  }
  return (
    <Badge tone="accent" icon={<CheckIcon className="w-3 h-3" />}>
      Live
    </Badge>
  );
}

export function AppShell({
  activeTab,
  onSelectTab,
  challengeDateLabel,
  statusProps,
  notice,
  onDismissNotice,
  politeAnnouncement,
  assertiveAnnouncement,
  children,
}) {
  return (
    <div
      className="min-h-screen w-full flex flex-col"
      style={{ backgroundColor: 'var(--dc-bg-canvas)', color: 'var(--dc-text-primary)' }}
    >
      <div className="dc-pitch-rule w-full shrink-0" aria-hidden="true" />

      <div className="w-full max-w-2xl mx-auto flex-1 flex flex-col px-3.5 py-3 sm:px-5 sm:py-4 gap-3">
        <header
          className="pb-2.5 border-b flex flex-col gap-2.5"
          style={{ borderColor: 'var(--dc-border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: 'var(--dc-accent-soft)',
                  borderColor: 'var(--dc-border-pitch)',
                  color: 'var(--dc-accent-text)',
                }}
                aria-hidden="true"
              >
                <CricketBallIcon className="w-4 h-4" />
              </div>

              <div className="min-w-0">
                <h1 className="text-sm font-semibold tracking-tight leading-tight m-0">
                  Daily Cricket
                </h1>
                <p
                  className="text-[11px] leading-tight mt-0.5 truncate m-0"
                  style={{ color: 'var(--dc-text-muted)' }}
                >
                  {challengeDateLabel}
                </p>
              </div>
            </div>

            <div className="shrink-0">
              <StatusIndicator {...statusProps} />
            </div>
          </div>

          <nav
            aria-label="Primary"
            className="grid grid-cols-3 gap-1 p-1 rounded-lg border"
            style={{
              backgroundColor: 'var(--dc-bg-surface-inset)',
              borderColor: 'var(--dc-border-subtle)',
            }}
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className="w-full py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer text-center"
                  style={
                    isActive
                      ? {
                          backgroundColor: 'var(--dc-bg-surface-elevated)',
                          color: 'var(--dc-accent-text)',
                          border: '1px solid var(--dc-border-pitch)',
                        }
                      : {
                          backgroundColor: 'transparent',
                          color: 'var(--dc-text-secondary)',
                          border: '1px solid transparent',
                        }
                  }
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </header>

        {/* Shared polite live region + assertive region for critical errors */}
        <div role="status" aria-live="polite" aria-atomic="true">
          {notice && notice.priority !== 'assertive' ? (
            <div
              className="rounded-lg border px-3 py-2 flex items-start justify-between gap-2 text-xs"
              style={
                notice.tone === 'warning'
                  ? {
                      backgroundColor: 'var(--dc-warning-bg)',
                      borderColor: 'var(--dc-warning-border)',
                      color: 'var(--dc-warning-text)',
                    }
                  : {
                      backgroundColor: 'var(--dc-accent-soft)',
                      borderColor: 'var(--dc-border-pitch)',
                      color: 'var(--dc-text-primary)',
                    }
              }
            >
              <div className="flex items-start gap-2 min-w-0">
                <span className="mt-0.5 shrink-0">
                  <InfoIcon className="w-3.5 h-3.5" />
                </span>
                <p className="m-0 leading-snug break-words">{notice.text}</p>
              </div>
              <button
                type="button"
                onClick={onDismissNotice}
                aria-label="Dismiss notice"
                className="p-0.5 rounded shrink-0 cursor-pointer opacity-80 hover:opacity-100"
                style={{ color: 'inherit' }}
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <span className="sr-only">{politeAnnouncement}</span>
          )}
        </div>

        <div role="alert" aria-live="assertive" aria-atomic="true" className="sr-only">
          {assertiveAnnouncement}
        </div>

        <main className="flex-1 flex flex-col gap-3 min-w-0">{children}</main>

        <footer
          className="pt-2.5 border-t flex items-center justify-between gap-2 text-[11px] flex-wrap"
          style={{
            borderColor: 'var(--dc-border-subtle)',
            color: 'var(--dc-text-muted)',
          }}
        >
          <span>One cricketer · Three clues · Three guesses</span>
          <span className="tabular-nums">v0.1.0</span>
        </footer>
      </div>
    </div>
  );
}
