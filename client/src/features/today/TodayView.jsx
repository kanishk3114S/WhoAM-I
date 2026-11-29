import { useRef, useState } from 'react';
import { Badge } from '../../components/ui/Badge.jsx';
import {
  AlertIcon,
  CheckIcon,
  CricketBallIcon,
  InfoIcon,
  LockIcon,
} from '../../components/ui/Icons.jsx';
import { TODAY_MOCK_CHALLENGE } from './todayMock.js';

const PREVIEW_STATES = [
  { id: 'none', label: 'Hide' },
  { id: 'submitting', label: 'Submitting' },
  { id: 'loading', label: 'Loading' },
  { id: 'empty', label: 'Empty Schedule' },
  { id: 'error', label: 'API Error' },
];

export function TodayView({ onAnnounce }) {
  const [guess, setGuess] = useState('');
  const [inlineError, setInlineError] = useState('');
  const [localFeedback, setLocalFeedback] = useState('');
  const [demoPreview, setDemoPreview] = useState('none');
  const inputRef = useRef(null);

  const challenge = TODAY_MOCK_CHALLENGE;

  function handleSubmit(event) {
    event.preventDefault();
    const trimmed = guess.trim();

    if (!trimmed) {
      const msg = "Please enter a cricketer's name before submitting.";
      setInlineError(msg);
      setLocalFeedback('');
      onAnnounce({ tone: 'error', text: msg });
      inputRef.current?.focus();
      return;
    }

    setInlineError('');
    const msg = `Preview shell: answer validation is not connected yet. "${trimmed}" was preserved and no attempt was consumed.`;
    setLocalFeedback(msg);
    onAnnounce({ tone: 'info', text: msg });
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Challenge prompt + 3-step clue progress */}
      <section aria-labelledby="today-heading" className="dc-surface p-3.5 flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div className="min-w-0">
            <p
              className="text-[11px] font-medium uppercase tracking-wider"
              style={{ color: 'var(--dc-accent-text)' }}
            >
              Daily Mystery Cricketer
            </p>
            <h2 id="today-heading" className="text-base font-semibold tracking-tight mt-0.5">
              Who am I?
            </h2>
          </div>

          <Badge tone="accent" className="tabular-nums">
            {challenge.attemptsRemaining} of {challenge.maxAttempts} attempts left
          </Badge>
        </div>

        {/* 3-step clue progress indicator */}
        <ol
          aria-label="Clue progression"
          className="grid grid-cols-3 gap-1.5"
        >
          {[1, 2, 3].map((step) => {
            const isUnlocked = step <= challenge.unlockedClues;
            return (
              <li
                key={step}
                className="rounded-md border px-2 py-1.5 flex items-center justify-center gap-1.5 text-[11px] font-medium tabular-nums"
                style={
                  isUnlocked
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
                {isUnlocked ? (
                  <CheckIcon className="w-3 h-3 shrink-0" />
                ) : (
                  <LockIcon className="w-3 h-3 shrink-0" />
                )}
                <span>Clue {step}</span>
              </li>
            );
          })}
        </ol>

        {/* Clue cards: 1 unlocked, 2 genuinely locked */}
        <div className="flex flex-col gap-2">
          <article
            aria-label="Clue 1"
            className="rounded-lg border p-3 flex flex-col gap-1.5"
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
                Clue {challenge.clueOne.order} · {challenge.clueOne.difficulty}
              </span>
              <span className="text-[11px]" style={{ color: 'var(--dc-text-muted)' }}>
                {challenge.clueOne.category}
              </span>
            </div>
            <p className="text-sm leading-relaxed m-0" style={{ color: 'var(--dc-text-primary)' }}>
              {challenge.clueOne.text}
            </p>
          </article>

          {challenge.lockedClues.map((locked) => (
            <article
              key={locked.order}
              aria-label={`Clue ${locked.order} locked`}
              className="rounded-lg border border-dashed px-3 py-2.5 flex items-start gap-2.5"
              style={{
                backgroundColor: 'var(--dc-bg-surface-inset)',
                borderColor: 'var(--dc-border-subtle)',
                color: 'var(--dc-text-muted)',
              }}
            >
              <LockIcon className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium m-0" style={{ color: 'var(--dc-text-secondary)' }}>
                  Clue {locked.order} · {locked.difficulty} (Locked)
                </p>
                <p className="text-xs m-0 mt-0.5 leading-snug">{locked.placeholder}</p>
              </div>
            </article>
          ))}
        </div>

        {/* Accessible Guess Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="pt-2 border-t flex flex-col gap-2"
          style={{ borderColor: 'var(--dc-border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="player-guess-input" className="text-xs font-medium">
              Enter cricketer name
            </label>
            <span className="text-[11px] tabular-nums" style={{ color: 'var(--dc-text-muted)' }}>
              3 attempts remaining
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
              placeholder="e.g. Full player name"
              value={guess}
              onChange={(event) => {
                setGuess(event.target.value);
                if (inlineError) {
                  setInlineError('');
                }
              }}
              aria-invalid={inlineError ? 'true' : 'false'}
              aria-describedby={inlineError ? 'guess-input-error' : 'guess-input-helper'}
              className="w-full min-w-0 flex-1 rounded-md border px-3 py-2 text-sm placeholder:opacity-60"
              style={{
                backgroundColor: 'var(--dc-bg-surface-inset)',
                borderColor: inlineError ? 'var(--dc-error-border)' : 'var(--dc-border-strong)',
                color: 'var(--dc-text-primary)',
              }}
            />
            <button
              type="submit"
              className="rounded-md px-3.5 py-2 text-xs font-semibold cursor-pointer shrink-0 transition-colors"
              style={{
                backgroundColor: 'var(--dc-accent)',
                color: '#042117',
              }}
            >
              Check Guess
            </button>
          </div>

          {inlineError ? (
            <p
              id="guess-input-error"
              className="text-xs m-0 flex items-center gap-1.5"
              style={{ color: 'var(--dc-error-text)' }}
            >
              <AlertIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{inlineError}</span>
            </p>
          ) : (
            <p
              id="guess-input-helper"
              className="text-[11px] m-0 leading-snug"
              style={{ color: 'var(--dc-text-muted)' }}
            >
              Local UI shell — server answer validation arrives in Phase 5.
            </p>
          )}

          {localFeedback && !inlineError ? (
            <p
              className="text-xs m-0 rounded-md border px-2.5 py-2 flex items-start gap-2"
              style={{
                backgroundColor: 'var(--dc-bg-surface-inset)',
                borderColor: 'var(--dc-border-pitch)',
                color: 'var(--dc-text-secondary)',
              }}
            >
              <InfoIcon className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>{localFeedback}</span>
            </p>
          ) : null}
        </form>
      </section>

      {/* Compact, clearly-labelled UI State Preview (Demo Only) */}
      <section aria-labelledby="preview-states-heading" className="dc-surface-inset p-3 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3
            id="preview-states-heading"
            className="text-[11px] font-semibold uppercase tracking-wider m-0"
            style={{ color: 'var(--dc-text-secondary)' }}
          >
            UI State Preview (Demo Only)
          </h3>
          <Badge tone="neutral">Non-live states</Badge>
        </div>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Preview UI states">
          {PREVIEW_STATES.map((state) => {
            const active = demoPreview === state.id;
            return (
              <button
                key={state.id}
                type="button"
                onClick={() => setDemoPreview(state.id)}
                aria-pressed={active}
                className="px-2 py-1 rounded text-[11px] font-medium border cursor-pointer"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--dc-accent-soft)',
                        borderColor: 'var(--dc-border-pitch)',
                        color: 'var(--dc-accent-text)',
                      }
                    : {
                        backgroundColor: 'var(--dc-bg-surface)',
                        borderColor: 'var(--dc-border-subtle)',
                        color: 'var(--dc-text-secondary)',
                      }
                }
              >
                {state.label}
              </button>
            );
          })}
        </div>

        {demoPreview === 'submitting' ? (
          <div
            className="rounded-md border p-2.5 flex flex-col gap-2"
            style={{
              backgroundColor: 'var(--dc-bg-surface)',
              borderColor: 'var(--dc-border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium" style={{ color: 'var(--dc-text-secondary)' }}>
                Demo: In-flight submit button styling
              </span>
              <Badge tone="accent">UI Preview</Badge>
            </div>
            <button
              type="button"
              disabled
              className="w-full sm:w-auto rounded-md px-3.5 py-2 text-xs font-semibold opacity-60 cursor-not-allowed"
              style={{
                backgroundColor: 'var(--dc-accent)',
                color: '#042117',
              }}
            >
              Checking guess...
            </button>
          </div>
        ) : null}

        {demoPreview === 'loading' ? (
          <div
            className="rounded-md border p-3 flex flex-col gap-2"
            style={{
              backgroundColor: 'var(--dc-bg-surface)',
              borderColor: 'var(--dc-border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium" style={{ color: 'var(--dc-text-secondary)' }}>
                Loading today&apos;s puzzle...
              </span>
              <Badge tone="neutral">UI Preview</Badge>
            </div>
            <div className="space-y-1.5" aria-hidden="true">
              <div
                className="h-3 w-2/3 rounded"
                style={{ backgroundColor: 'var(--dc-bg-surface-elevated)' }}
              />
              <div
                className="h-3 w-full rounded"
                style={{ backgroundColor: 'var(--dc-bg-surface-elevated)' }}
              />
            </div>
          </div>
        ) : null}

        {demoPreview === 'empty' ? (
          <div
            className="rounded-md border p-3 flex items-start gap-2.5"
            style={{
              backgroundColor: 'var(--dc-bg-surface)',
              borderColor: 'var(--dc-warning-border)',
            }}
          >
            <CricketBallIcon className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-xs font-medium m-0" style={{ color: 'var(--dc-warning-text)' }}>
                  Empty Schedule State
                </p>
                <Badge tone="warning">UI Preview</Badge>
              </div>
              <p className="text-xs m-0 mt-1" style={{ color: 'var(--dc-text-secondary)' }}>
                Today&apos;s challenge is being prepared. Please check again soon.
              </p>
            </div>
          </div>
        ) : null}

        {demoPreview === 'error' ? (
          <div
            className="rounded-md border p-3 flex items-start gap-2.5"
            style={{
              backgroundColor: 'var(--dc-bg-surface)',
              borderColor: 'var(--dc-error-border)',
            }}
          >
            <AlertIcon className="w-4 h-4 mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-xs font-medium m-0" style={{ color: 'var(--dc-error-text)' }}>
                  API Unavailable State
                </p>
                <Badge tone="error">UI Preview</Badge>
              </div>
              <p className="text-xs m-0 mt-1" style={{ color: 'var(--dc-text-secondary)' }}>
                Unable to reach the Daily Cricket API. Your typed guess is preserved and no attempt was lost.
              </p>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
