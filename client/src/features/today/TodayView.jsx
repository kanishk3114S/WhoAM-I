import { useRef } from 'react';
import { Badge } from '../../components/ui/Badge.jsx';
import {
  AlertIcon,
  CheckIcon,
  CricketBallIcon,
  InfoIcon,
  LockIcon,
  ReplayIcon,
} from '../../components/ui/Icons.jsx';

const LOCKED_CLUE_SLOTS = [
  { order: 2, difficulty: 'Medium' },
  { order: 3, difficulty: 'Easy' },
];

function formatDifficulty(difficulty) {
  if (!difficulty) return '';
  return difficulty.charAt(0).toUpperCase() + difficulty.slice(1);
}

export function TodayView({ game }) {
  const inputRef = useRef(null);
  const resultHeadingRef = useRef(null);
  const retryButtonRef = useRef(null);

  const {
    phase,
    isSyncing,
    isSubmitting,
    session,
    guess,
    inlineFeedback,
    pendingRetry,
    loadError,
    storageWarning,
    updateGuessInput,
    submitGuess,
    retryPendingGuess,
    refreshDailyGame,
  } = game;

  function focusInput() {
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function focusResultHeading() {
    requestAnimationFrame(() => resultHeadingRef.current?.focus());
  }

  function focusRetryButton() {
    requestAnimationFrame(() => retryButtonRef.current?.focus());
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    void submitGuess({
      onEmptyValidation: focusInput,
      onAfterIncorrect: focusInput,
      onAfterComplete: focusResultHeading,
      onAfterRetryableError: focusRetryButton,
    });
  }

  if (phase === 'config_error') {
    return (
      <section aria-labelledby="config-error-heading" className="dc-surface p-4 flex flex-col gap-2">
        <div className="flex items-center gap-2" style={{ color: 'var(--dc-error-text)' }}>
          <AlertIcon className="w-4 h-4 shrink-0" />
          <h2 id="config-error-heading" className="text-sm font-semibold m-0">
            Configuration Error
          </h2>
        </div>
        <p className="text-xs m-0 leading-relaxed" style={{ color: 'var(--dc-text-secondary)' }}>
          {loadError}
        </p>
      </section>
    );
  }

  if (phase === 'loading' && !session) {
    return (
      <section
        aria-label="Loading today's challenge"
        aria-busy="true"
        className="dc-surface p-4 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="space-y-1.5 flex-1">
            <div
              className="h-3 w-28 rounded"
              style={{ backgroundColor: 'var(--dc-bg-surface-elevated)' }}
            />
            <div
              className="h-5 w-36 rounded"
              style={{ backgroundColor: 'var(--dc-bg-surface-elevated)' }}
            />
          </div>
          <Badge tone="neutral">
            <span className="inline-flex items-center gap-1.5">
              <span className="dc-spinner" aria-hidden="true" />
              <span>Loading</span>
            </span>
          </Badge>
        </div>
        <div
          className="h-20 w-full rounded-lg border"
          style={{
            backgroundColor: 'var(--dc-bg-surface-inset)',
            borderColor: 'var(--dc-border-subtle)',
          }}
        />
        <div
          className="h-12 w-full rounded-lg border border-dashed"
          style={{
            backgroundColor: 'var(--dc-bg-surface-inset)',
            borderColor: 'var(--dc-border-subtle)',
          }}
        />
      </section>
    );
  }

  if (phase === 'unavailable') {
    return (
      <section
        aria-labelledby="unavailable-heading"
        className="dc-surface p-4 flex flex-col gap-3"
      >
        <div className="flex items-start gap-2.5">
          <span style={{ color: 'var(--dc-warning-text)' }} className="mt-0.5 shrink-0">
            <CricketBallIcon className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="unavailable-heading" className="text-sm font-semibold m-0">
              Challenge Being Prepared
            </h2>
            <p
              className="text-xs m-0 mt-1 leading-relaxed"
              style={{ color: 'var(--dc-text-secondary)' }}
            >
              {loadError || "Today's challenge is being prepared. Please check again soon."}
            </p>
          </div>
        </div>
        <div>
          <button
            ref={retryButtonRef}
            type="button"
            onClick={() => void refreshDailyGame()}
            disabled={isSyncing}
            className="px-3 py-1.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: 'var(--dc-bg-surface-elevated)',
              borderColor: 'var(--dc-border-strong)',
              color: 'var(--dc-text-primary)',
            }}
          >
            <ReplayIcon className="w-3.5 h-3.5" />
            <span>{isSyncing ? 'Checking...' : 'Check again'}</span>
          </button>
        </div>
      </section>
    );
  }

  if (phase === 'error' && !session) {
    return (
      <section aria-labelledby="load-error-heading" className="dc-surface p-4 flex flex-col gap-3">
        <div className="flex items-start gap-2.5">
          <span style={{ color: 'var(--dc-error-text)' }} className="mt-0.5 shrink-0">
            <AlertIcon className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="load-error-heading" className="text-sm font-semibold m-0">
              Unable to Connect
            </h2>
            <p
              className="text-xs m-0 mt-1 leading-relaxed"
              style={{ color: 'var(--dc-text-secondary)' }}
            >
              {loadError || 'Unable to reach the Daily Cricket API.'}
            </p>
          </div>
        </div>
        <div>
          <button
            ref={retryButtonRef}
            type="button"
            onClick={() => void refreshDailyGame()}
            disabled={isSyncing}
            className="px-3 py-1.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: 'var(--dc-accent-soft)',
              borderColor: 'var(--dc-border-pitch)',
              color: 'var(--dc-accent-text)',
            }}
          >
            <ReplayIcon className="w-3.5 h-3.5" />
            <span>{isSyncing ? 'Connecting...' : 'Retry connection'}</span>
          </button>
        </div>
      </section>
    );
  }

  if (!session) {
    return null;
  }

  const isCompleted = session.status === 'won' || session.status === 'lost';
  const isExpired = session.status === 'expired';
  const isPlaying = session.status === 'playing';
  const unlockedCount = isCompleted ? 3 : session.unlockedClues || 1;
  const cluesByOrder = new Map((session.clues || []).map((c) => [c.order, c]));
  const formDisabled = !isPlaying || isSubmitting || isSyncing || Boolean(loadError);

  return (
    <div className="flex flex-col gap-3">
      {storageWarning ? (
        <div
          className="rounded-lg border px-3 py-2 text-xs flex items-start gap-2"
          style={{
            backgroundColor: 'var(--dc-warning-bg)',
            borderColor: 'var(--dc-warning-border)',
            color: 'var(--dc-warning-text)',
          }}
        >
          <InfoIcon className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <p className="m-0 leading-snug">{storageWarning}</p>
        </div>
      ) : null}

      {loadError && session ? (
        <div
          className="rounded-lg border px-3 py-2.5 text-xs flex flex-col gap-2"
          style={{
            backgroundColor: 'var(--dc-error-bg)',
            borderColor: 'var(--dc-error-border)',
            color: 'var(--dc-error-text)',
          }}
        >
          <div className="flex items-start gap-2">
            <AlertIcon className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <p className="m-0 leading-snug">
              {loadError} Showing your last cached state until connection returns.
            </p>
          </div>
          <div>
            <button
              ref={retryButtonRef}
              type="button"
              onClick={() => void refreshDailyGame()}
              disabled={isSyncing}
              className="px-2.5 py-1 rounded border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--dc-bg-surface)',
                borderColor: 'var(--dc-error-border)',
                color: 'var(--dc-text-primary)',
              }}
            >
              <ReplayIcon className="w-3 h-3" />
              <span>{isSyncing ? 'Reconnecting...' : 'Retry connection'}</span>
            </button>
          </div>
        </div>
      ) : null}

      <section aria-labelledby="today-heading" className="dc-surface p-3.5 flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="min-w-0">
            <p
              className="text-[11px] font-medium uppercase tracking-wider m-0"
              style={{ color: 'var(--dc-accent-text)' }}
            >
              Daily Mystery Cricketer
            </p>
            <h2 id="today-heading" className="text-base font-semibold tracking-tight m-0 mt-0.5">
              Who am I?
            </h2>
          </div>

          {isPlaying ? (
            <Badge tone="accent" className="tabular-nums">
              {session.attemptsRemaining} of 3 attempts left
            </Badge>
          ) : session.status === 'won' ? (
            <Badge tone="success" icon={<CheckIcon className="w-3 h-3" />} className="tabular-nums">
              Solved in {session.attemptsUsed}/3
            </Badge>
          ) : (
            <Badge tone="error" className="tabular-nums">
              {isExpired ? 'Challenge Ended' : '0 of 3 left'}
            </Badge>
          )}
        </div>

        {/* 3-step clue progression */}
        <ol aria-label="Clue progression" className="grid grid-cols-3 gap-1.5 list-none p-0 m-0">
          {[1, 2, 3].map((step) => {
            const unlocked = step <= unlockedCount && cluesByOrder.has(step);
            return (
              <li
                key={step}
                className="rounded-md border px-2 py-1.5 flex items-center justify-center gap-1.5 text-[11px] font-medium tabular-nums"
                style={
                  unlocked
                    ? {
                        backgroundColor: 'var(--dc-accent-soft)',
                        borderColor: 'var(--dc-border-pitch)',
                        color: 'var(--dc-accent-text)',
                      }
                    : {
                        backgroundColor: 'var(--dc-bg-surface-inset)',
                        borderColor: 'var(--dc-border-subtle)',
                        color: 'var(--dc-text-muted)',
                      }
                }
              >
                {unlocked ? (
                  <CheckIcon className="w-3 h-3 shrink-0" />
                ) : (
                  <LockIcon className="w-3 h-3 shrink-0" />
                )}
                <span>Clue {step}</span>
              </li>
            );
          })}
        </ol>

        {/* Server-delivered clues & genuinely locked slots */}
        <div className="flex flex-col gap-2">
          {[1, 2, 3].map((order) => {
            const clue = cluesByOrder.get(order);
            if (clue) {
              return (
                <article
                  key={order}
                  aria-label={`Clue ${order}`}
                  className="dc-clue-enter rounded-lg border p-3 flex flex-col gap-1.5"
                  style={{
                    backgroundColor: 'var(--dc-bg-surface-elevated)',
                    borderColor: 'var(--dc-border-pitch)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span
                      className="text-[11px] font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--dc-accent-text)' }}
                    >
                      Clue {clue.order} · {formatDifficulty(clue.difficulty)}
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed m-0" style={{ color: 'var(--dc-text-primary)' }}>
                    {clue.text}
                  </p>
                </article>
              );
            }

            const lockedMeta = LOCKED_CLUE_SLOTS.find((slot) => slot.order === order);
            return (
              <article
                key={order}
                aria-label={`Clue ${order} locked`}
                className="rounded-lg border border-dashed px-3 py-2.5 flex items-start gap-2.5"
                style={{
                  backgroundColor: 'var(--dc-bg-surface-inset)',
                  borderColor: 'var(--dc-border-subtle)',
                  color: 'var(--dc-text-muted)',
                }}
              >
                <LockIcon className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p
                    className="text-[11px] font-medium m-0"
                    style={{ color: 'var(--dc-text-secondary)' }}
                  >
                    Clue {order} · {lockedMeta?.difficulty || ''} (Locked)
                  </p>
                  <p className="text-xs m-0 mt-0.5 leading-snug">
                    Unlock the next clue after an incorrect guess.
                  </p>
                </div>
              </article>
            );
          })}
        </div>

        {/* Completed Reveal Card — strictly gated behind completed server status */}
        {isCompleted && session.playerReveal ? (
          <section
            aria-labelledby="reveal-heading"
            className="dc-reveal-enter rounded-lg border p-3.5 flex flex-col gap-2"
            style={{
              backgroundColor:
                session.status === 'won' ? 'var(--dc-success-bg)' : 'var(--dc-bg-surface-elevated)',
              borderColor:
                session.status === 'won' ? 'var(--dc-success-border)' : 'var(--dc-border-strong)',
            }}
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3
                id="reveal-heading"
                ref={resultHeadingRef}
                tabIndex={-1}
                className="text-xs font-semibold uppercase tracking-wider m-0 outline-none"
                style={{
                  color:
                    session.status === 'won' ? 'var(--dc-success-text)' : 'var(--dc-text-secondary)',
                }}
              >
                {session.status === 'won'
                  ? `Solved in ${session.attemptsUsed} ${session.attemptsUsed === 1 ? 'attempt' : 'attempts'}`
                  : 'Out of attempts (3/3)'}
              </h3>
              <span className="text-[11px]" style={{ color: 'var(--dc-text-muted)' }}>
                {session.status === 'won' ? 'Official Daily Win' : 'Come back tomorrow'}
              </span>
            </div>

            <div>
              <p className="text-base font-semibold tracking-tight m-0">
                {session.playerReveal.canonicalName}
              </p>
              <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--dc-accent-text)' }}>
                {session.playerReveal.country} · {session.playerReveal.role}
              </p>
              {session.playerReveal.profileSummary ? (
                <p
                  className="text-xs m-0 mt-1.5 leading-relaxed"
                  style={{ color: 'var(--dc-text-secondary)' }}
                >
                  {session.playerReveal.profileSummary}
                </p>
              ) : null}
            </div>
          </section>
        ) : null}

        {/* Active Guess Form */}
        {isPlaying ? (
          <form
            onSubmit={handleFormSubmit}
            noValidate
            className="pt-2 border-t flex flex-col gap-2"
            style={{ borderColor: 'var(--dc-border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="player-guess-input" className="text-xs font-medium">
                Enter cricketer name
              </label>
              <span className="text-[11px] tabular-nums" style={{ color: 'var(--dc-text-muted)' }}>
                {session.attemptsRemaining}{' '}
                {session.attemptsRemaining === 1 ? 'attempt' : 'attempts'} remaining
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                ref={inputRef}
                id="player-guess-input"
                name="guess"
                type="text"
                autoComplete="off"
                spellCheck="false"
                disabled={formDisabled}
                placeholder="e.g. Full player name"
                value={guess}
                onChange={(event) => updateGuessInput(event.target.value)}
                aria-invalid={inlineFeedback?.tone === 'error' ? 'true' : 'false'}
                aria-describedby={inlineFeedback ? 'guess-input-feedback' : undefined}
                className="w-full min-w-0 flex-1 rounded-md border px-3 py-2 text-sm placeholder:opacity-60 disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--dc-bg-surface-inset)',
                  borderColor:
                    inlineFeedback?.tone === 'error'
                      ? 'var(--dc-error-border)'
                      : 'var(--dc-border-strong)',
                  color: 'var(--dc-text-primary)',
                }}
              />
              <button
                type="submit"
                disabled={formDisabled}
                className="rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer shrink-0 inline-flex items-center justify-center gap-1.5 transition-opacity disabled:opacity-60 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: 'var(--dc-accent)',
                  color: '#042117',
                }}
              >
                {isSubmitting ? (
                  <>
                    <span className="dc-spinner" aria-hidden="true" />
                    <span>Checking...</span>
                  </>
                ) : (
                  <span>Check guess</span>
                )}
              </button>
            </div>

            {inlineFeedback ? (
              <p
                id="guess-input-feedback"
                className={`text-xs m-0 flex items-start gap-1.5 ${
                  inlineFeedback.tone === 'error' ? 'dc-error-nudge' : ''
                }`}
                style={{
                  color:
                    inlineFeedback.tone === 'error'
                      ? 'var(--dc-error-text)'
                      : inlineFeedback.tone === 'warning'
                        ? 'var(--dc-warning-text)'
                        : 'var(--dc-text-secondary)',
                }}
              >
                <span className="mt-0.5 shrink-0">
                  {inlineFeedback.tone === 'error' || inlineFeedback.tone === 'warning' ? (
                    <AlertIcon className="w-3.5 h-3.5" />
                  ) : (
                    <InfoIcon className="w-3.5 h-3.5" />
                  )}
                </span>
                <span>{inlineFeedback.text}</span>
              </p>
            ) : null}

            {pendingRetry ? (
              <div
                className="rounded-md border p-2.5 flex flex-col gap-2"
                style={{
                  backgroundColor: 'var(--dc-warning-bg)',
                  borderColor: 'var(--dc-warning-border)',
                  color: 'var(--dc-warning-text)',
                }}
              >
                <p className="text-xs m-0 leading-snug">{pendingRetry.message}</p>
                <div>
                  <button
                    ref={retryButtonRef}
                    type="button"
                    disabled={isSubmitting || isSyncing}
                    onClick={() =>
                      void retryPendingGuess({
                        onAfterIncorrect: focusInput,
                        onAfterComplete: focusResultHeading,
                        onAfterRetryableError: focusRetryButton,
                      })
                    }
                    className="px-2.5 py-1.5 rounded border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: 'var(--dc-bg-surface)',
                      borderColor: 'var(--dc-warning-border)',
                      color: 'var(--dc-text-primary)',
                    }}
                  >
                    <ReplayIcon className="w-3.5 h-3.5" />
                    <span>{isSubmitting ? 'Retrying...' : 'Retry guess'}</span>
                  </button>
                </div>
              </div>
            ) : null}
          </form>
        ) : null}
      </section>
    </div>
  );
}
