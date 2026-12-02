import { useCallback, useEffect, useRef, useState } from 'react';
import { getClientConfig } from '../../config/env.js';
import { ApiError } from '../../services/api-error.js';
import {
  createRequestId,
  startDailyGame,
  submitDailyGuess,
} from '../../services/daily-game.api.js';
import { getOrCreateInstallationId } from '../../services/installation.service.js';
import {
  MAX_PENDING_GUESS_LENGTH,
  clearPendingGuess,
  writeCachedSession,
  writePendingGuess,
} from '../../services/storage.service.js';

function mergeSessionAfterGuess(prevSession, guessResponse) {
  const prevClues = Array.isArray(prevSession?.clues) ? prevSession.clues : [];
  let nextClues = prevClues;

  if (Array.isArray(guessResponse.clues) && guessResponse.clues.length > 0) {
    nextClues = guessResponse.clues;
  } else if (guessResponse.newlyUnlockedClue) {
    const clueMap = new Map(prevClues.map((c) => [c.order, c]));
    clueMap.set(guessResponse.newlyUnlockedClue.order, guessResponse.newlyUnlockedClue);
    nextClues = [...clueMap.values()].sort((a, b) => a.order - b.order);
  }

  return {
    ...prevSession,
    status: guessResponse.status,
    attemptsUsed: guessResponse.attemptsUsed,
    attemptsRemaining: guessResponse.attemptsRemaining,
    unlockedClues: guessResponse.unlockedClues,
    clues: nextClues,
    playerReveal: guessResponse.playerReveal ?? null,
  };
}

export function useDailyGame({ onAnnounce }) {
  const [phase, setPhase] = useState('loading'); // loading | ready | unavailable | error | config_error
  const [isSyncing, setIsSyncing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [session, setSession] = useState(null);
  const [guess, setGuess] = useState('');
  const [inlineFeedback, setInlineFeedback] = useState(null); // { tone, text }
  const [pendingRetry, setPendingRetry] = useState(null); // { challengeDate, sessionId, requestId, guess, message, retryAfterSeconds }
  const [loadError, setLoadError] = useState(null);
  const [storageWarning, setStorageWarning] = useState(null);

  const installationIdRef = useRef(null);
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef(null);
  const isMountedRef = useRef(true);

  const applyStartSuccess = useCallback(
    async (serverDto, restoredPending) => {
      setSession(serverDto);
      setLoadError(null);
      setPhase('ready');

      const cacheRes = await writeCachedSession(serverDto);
      if (isMountedRef.current && cacheRes.warning) {
        setStorageWarning(cacheRes.warning);
      }

      const pendingMatchesActive =
        restoredPending &&
        serverDto.status === 'playing' &&
        restoredPending.challengeDate === serverDto.challengeDate &&
        restoredPending.sessionId === serverDto.sessionId;

      if (pendingMatchesActive) {
        setGuess(restoredPending.guess);
        setPendingRetry({
          ...restoredPending,
          message:
            'A previous guess submission did not finish. You can safely retry with the same request ID.',
          retryAfterSeconds: null,
        });
      } else {
        setPendingRetry(null);
        await clearPendingGuess();
      }
    },
    []
  );

  const loadDailySession = useCallback(async () => {
    const config = getClientConfig();
    if (!config.ok) {
      setPhase('config_error');
      setLoadError(config.configError);
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const seq = ++requestSeqRef.current;

    setIsSyncing(true);
    setLoadError(null);

    try {
      const { installationId, state: storedState, warning } =
        await getOrCreateInstallationId();
      if (!isMountedRef.current || seq !== requestSeqRef.current) return;

      installationIdRef.current = installationId;
      if (warning) {
        setStorageWarning(warning);
      }

      // Fast cached render only for non-stale presentation while authoritative /start is in flight
      const cachedDates = Object.keys(storedState.dailySessions || {}).sort();
      const latestDate = cachedDates[cachedDates.length - 1];
      if (latestDate && !session) {
        setSession(storedState.dailySessions[latestDate]);
        setPhase('ready');
      } else if (!session) {
        setPhase('loading');
      }

      const serverDto = await startDailyGame(
        { installationId },
        { signal: controller.signal }
      );
      if (!isMountedRef.current || seq !== requestSeqRef.current) return;

      await applyStartSuccess(serverDto, storedState.pendingGuess);
    } catch (error) {
      if (!isMountedRef.current || seq !== requestSeqRef.current) return;
      if (error?.name === 'AbortError' && controller.signal.aborted) {
        return;
      }

      const apiErr =
        error instanceof ApiError
          ? error
          : new ApiError({
              kind: 'network',
              code: 'NETWORK_ERROR',
              message: 'Could not reach the Daily Cricket API.',
              retryable: true,
            });

      if (apiErr.code === 'PUZZLE_UNAVAILABLE') {
        setSession(null);
        setPendingRetry(null);
        setPhase('unavailable');
        setLoadError(apiErr.message);
        onAnnounce?.({ tone: 'warning', text: apiErr.message, priority: 'polite' });
      } else {
        setLoadError(apiErr.message);
        if (!session) {
          setPhase('error');
        }
        onAnnounce?.({ tone: 'error', text: apiErr.message, priority: 'assertive' });
      }
    } finally {
      if (isMountedRef.current && seq === requestSeqRef.current) {
        setIsSyncing(false);
      }
    }
  }, [applyStartSuccess, onAnnounce, session]);

  useEffect(() => {
    isMountedRef.current = true;
    void loadDailySession();

    return () => {
      isMountedRef.current = false;
      abortControllerRef.current?.abort();
    };
    // Initial load once on mount; explicit refreshes call loadDailySession
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const executeGuessRequest = useCallback(
    async ({ rawGuess, requestId, targetSession, onAfterIncorrect, onAfterComplete, onAfterRetryableError }) => {
      const installationId = installationIdRef.current;
      if (!installationId || !targetSession?.sessionId) {
        return;
      }

      setIsSubmitting(true);
      setInlineFeedback(null);

      const pendingRecord = {
        challengeDate: targetSession.challengeDate,
        sessionId: targetSession.sessionId,
        requestId,
        guess: rawGuess.slice(0, MAX_PENDING_GUESS_LENGTH),
        createdAt: new Date().toISOString(),
      };
      const pendingWrite = await writePendingGuess(pendingRecord);
      if (isMountedRef.current && pendingWrite.warning) {
        setStorageWarning(pendingWrite.warning);
      }

      try {
        const response = await submitDailyGuess({
          installationId,
          sessionId: targetSession.sessionId,
          guess: pendingRecord.guess,
          requestId,
        });
        if (!isMountedRef.current) return;

        await clearPendingGuess();
        setPendingRetry(null);

        const nextSession = mergeSessionAfterGuess(targetSession, response);
        setSession(nextSession);
        setGuess('');

        const cacheWrite = await writeCachedSession(nextSession);
        if (isMountedRef.current && cacheWrite.warning) {
          setStorageWarning(cacheWrite.warning);
        }

        if (nextSession.status === 'won') {
          onAnnounce?.({
            tone: 'success',
            text: `Correct! You solved today's challenge in ${nextSession.attemptsUsed} of 3 attempts.`,
            priority: 'polite',
          });
          onAfterComplete?.();
        } else if (nextSession.status === 'lost') {
          onAnnounce?.({
            tone: 'info',
            text: `Out of attempts. Today's cricketer was ${nextSession.playerReveal?.canonicalName || 'revealed'}.`,
            priority: 'polite',
          });
          onAfterComplete?.();
        } else {
          const msg = `Incorrect guess. Clue ${nextSession.unlockedClues} unlocked. ${nextSession.attemptsRemaining} ${
            nextSession.attemptsRemaining === 1 ? 'attempt' : 'attempts'
          } remaining.`;
          setInlineFeedback({ tone: 'info', text: msg });
          onAnnounce?.({ tone: 'info', text: msg, priority: 'polite' });
          onAfterIncorrect?.();
        }
      } catch (error) {
        if (!isMountedRef.current) return;

        const apiErr =
          error instanceof ApiError
            ? error
            : new ApiError({
                kind: 'network',
                code: 'NETWORK_ERROR',
                message: 'Could not reach the Daily Cricket API. Retry without losing an attempt.',
                retryable: true,
              });

        if (apiErr.code === 'DUPLICATE_GUESS') {
          await clearPendingGuess();
          setPendingRetry(null);
          setInlineFeedback({ tone: 'warning', text: apiErr.message });
          onAnnounce?.({ tone: 'warning', text: apiErr.message, priority: 'polite' });
          onAfterIncorrect?.();
          return;
        }

        if (apiErr.code === 'EMPTY_GUESS' || apiErr.code === 'VALIDATION_ERROR') {
          await clearPendingGuess();
          setPendingRetry(null);
          setInlineFeedback({ tone: 'error', text: apiErr.message });
          onAnnounce?.({ tone: 'error', text: apiErr.message, priority: 'assertive' });
          onAfterIncorrect?.();
          return;
        }

        if (
          apiErr.code === 'SESSION_EXPIRED' ||
          apiErr.code === 'SESSION_COMPLETED' ||
          apiErr.code === 'IDEMPOTENCY_CONFLICT' ||
          apiErr.code === 'SESSION_NOT_FOUND'
        ) {
          await clearPendingGuess();
          setPendingRetry(null);
          setInlineFeedback({ tone: 'warning', text: apiErr.message });
          onAnnounce?.({ tone: 'warning', text: apiErr.message, priority: 'polite' });
          await loadDailySession();
          return;
        }

        // Network / timeout / 5xx / 429: preserve typed guess + exact requestId for safe retry
        setPendingRetry({
          ...pendingRecord,
          message: apiErr.message,
          retryAfterSeconds: apiErr.retryAfterSeconds ?? null,
        });
        onAnnounce?.({ tone: 'error', text: apiErr.message, priority: 'assertive' });
        onAfterRetryableError?.();
      } finally {
        if (isMountedRef.current) {
          setIsSubmitting(false);
        }
      }
    },
    [loadDailySession, onAnnounce]
  );

  const submitGuess = useCallback(
    async (callbacks = {}) => {
      if (isSubmitting || isSyncing || !session || session.status !== 'playing') {
        return;
      }

      const trimmed = guess.trim();
      if (!trimmed) {
        const msg = 'Please enter a cricketer name before submitting.';
        setInlineFeedback({ tone: 'error', text: msg });
        onAnnounce?.({ tone: 'error', text: msg, priority: 'assertive' });
        callbacks.onEmptyValidation?.();
        return;
      }

      if (trimmed.length > MAX_PENDING_GUESS_LENGTH) {
        const msg = `Guess must not exceed ${MAX_PENDING_GUESS_LENGTH} characters.`;
        setInlineFeedback({ tone: 'error', text: msg });
        onAnnounce?.({ tone: 'error', text: msg, priority: 'assertive' });
        callbacks.onEmptyValidation?.();
        return;
      }

      const requestId =
        pendingRetry && pendingRetry.guess === guess
          ? pendingRetry.requestId
          : createRequestId();

      await executeGuessRequest({
        rawGuess: guess,
        requestId,
        targetSession: session,
        ...callbacks,
      });
    },
    [executeGuessRequest, guess, isSubmitting, isSyncing, onAnnounce, pendingRetry, session]
  );

  const retryPendingGuess = useCallback(
    async (callbacks = {}) => {
      if (isSubmitting || !pendingRetry || !session || session.status !== 'playing') {
        return;
      }

      await executeGuessRequest({
        rawGuess: pendingRetry.guess,
        requestId: pendingRetry.requestId,
        targetSession: session,
        ...callbacks,
      });
    },
    [executeGuessRequest, isSubmitting, pendingRetry, session]
  );

  const updateGuessInput = useCallback(
    (nextValue) => {
      setGuess(nextValue);
      if (inlineFeedback) {
        setInlineFeedback(null);
      }
      if (pendingRetry && nextValue !== pendingRetry.guess) {
        setPendingRetry(null);
        void clearPendingGuess();
      }
    },
    [inlineFeedback, pendingRetry]
  );

  return {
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
    refreshDailyGame: loadDailySession,
  };
}
