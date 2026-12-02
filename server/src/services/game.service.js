import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { DailyPuzzle } from '../models/DailyPuzzle.js';
import { GameSession } from '../models/GameSession.js';
import { Player } from '../models/Player.js';
import { getChallengeDate } from './challenge-date.service.js';
import { toDailyGuessResponseDto, toDailyStartResponseDto } from '../dtos/daily-game.dto.js';
import {
  computeRequestFingerprint,
  hashInstallationId,
  normalizeGuess,
} from '../utils/normalize-guess.js';
import { createAppError } from '../validators/game.validator.js';

const MAX_ATTEMPTS = 3;
const MAX_CONCURRENCY_RETRIES = 6;

async function findPublishedPuzzleAndPlayer(challengeDate) {
  const puzzle = await DailyPuzzle.findOne({
    challengeDate,
    timezone: env.challengeTimezone,
    status: 'published',
  }).lean();

  if (!puzzle) {
    throw createAppError(
      503,
      'PUZZLE_UNAVAILABLE',
      "Today's challenge is being prepared. Please check again soon."
    );
  }

  const player = await Player.findOne({
    playerId: puzzle.playerId,
    contentStatus: 'approved',
  }).lean();

  if (!player) {
    throw createAppError(
      503,
      'PUZZLE_UNAVAILABLE',
      "Today's challenge is being prepared. Please check again soon."
    );
  }

  return { puzzle, player };
}

export async function startDailySession({ installationId, now = new Date() }) {
  const challengeDate = getChallengeDate(now, env.challengeTimezone);
  const { puzzle, player } = await findPublishedPuzzleAndPlayer(challengeDate);
  const installationIdHash = hashInstallationId(installationId);

  let session;
  try {
    session = await GameSession.findOneAndUpdate(
      {
        installationIdHash,
        challengeDate,
        mode: 'daily',
      },
      {
        $setOnInsert: {
          sessionId: crypto.randomUUID(),
          installationIdHash,
          challengeDate,
          mode: 'daily',
          attemptsUsed: 0,
          normalizedGuesses: [],
          status: 'playing',
          unlockedClues: 1,
          processedRequests: [],
          result: null,
          completedAt: null,
        },
      },
      {
        upsert: true,
        returnDocument: 'after',
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    ).lean();
  } catch (error) {
    // Handle concurrent first-insert race on unique { installationIdHash, challengeDate, mode }
    if (error?.code === 11000) {
      session = await GameSession.findOne({
        installationIdHash,
        challengeDate,
        mode: 'daily',
      }).lean();
    } else {
      throw error;
    }
  }

  if (!session) {
    throw createAppError(500, 'INTERNAL_ERROR', 'Unable to initialize daily session.');
  }

  return toDailyStartResponseDto({ puzzle, session, player });
}

export async function submitDailyGuess({
  installationId,
  sessionId,
  normalizedGuess,
  requestId,
  now = new Date(),
}) {
  const currentChallengeDate = getChallengeDate(now, env.challengeTimezone);
  const installationIdHash = hashInstallationId(installationId);
  const fingerprint = computeRequestFingerprint(
    installationIdHash,
    sessionId,
    normalizedGuess
  );

  for (let attempt = 0; attempt < MAX_CONCURRENCY_RETRIES; attempt += 1) {
    const session = await GameSession.findOne({
      sessionId,
      installationIdHash,
      mode: 'daily',
    }).lean();

    if (!session) {
      throw createAppError(404, 'SESSION_NOT_FOUND', 'Daily game session was not found.');
    }

    // 1. Idempotency check before state checks so completed/retried requests always replay cleanly
    const existingRequest = (session.processedRequests || []).find(
      (entry) => entry.requestId === requestId
    );
    if (existingRequest) {
      if (existingRequest.fingerprint === fingerprint) {
        return {
          status: existingRequest.httpStatus || 200,
          body: existingRequest.responsePayload,
        };
      }
      throw createAppError(
        409,
        'IDEMPOTENCY_CONFLICT',
        'Request ID was already used with a different guess.'
      );
    }

    // 2. Date boundary check: expire stale daily session without consuming attempts
    if (session.challengeDate !== currentChallengeDate) {
      if (session.status === 'playing') {
        await GameSession.findOneAndUpdate(
          {
            _id: session._id,
            installationIdHash,
            status: 'playing',
          },
          {
            $set: {
              status: 'expired',
              result: null,
              completedAt: now,
            },
          },
          { runValidators: true }
        );
      }
      throw createAppError(
        409,
        'SESSION_EXPIRED',
        "This daily challenge has ended. Please start today's challenge."
      );
    }

    if (session.status === 'expired') {
      throw createAppError(
        409,
        'SESSION_EXPIRED',
        "This daily challenge has ended. Please start today's challenge."
      );
    }

    if (session.status === 'won' || session.status === 'lost' || session.attemptsUsed >= MAX_ATTEMPTS) {
      throw createAppError(
        409,
        'SESSION_COMPLETED',
        'This daily challenge is already completed.'
      );
    }

    // 3. Duplicate guess guard (non-consuming)
    if ((session.normalizedGuesses || []).includes(normalizedGuess)) {
      throw createAppError(409, 'DUPLICATE_GUESS', 'You have already tried that name.');
    }

    // 4. Authoritative puzzle + approved player lookup
    const { puzzle, player } = await findPublishedPuzzleAndPlayer(currentChallengeDate);
    if (puzzle.challengeDate !== session.challengeDate) {
      throw createAppError(409, 'SESSION_EXPIRED', 'Session does not match current challenge.');
    }

    const acceptedNormalizedNames = new Set(
      [player.canonicalName, ...(player.acceptedAliases || [])]
        .map(normalizeGuess)
        .filter(Boolean)
    );
    const isCorrect = acceptedNormalizedNames.has(normalizedGuess);

    const nextAttemptsUsed = session.attemptsUsed + 1;
    const nextStatus = isCorrect
      ? 'won'
      : nextAttemptsUsed >= MAX_ATTEMPTS
        ? 'lost'
        : 'playing';
    const nextUnlockedClues = nextStatus === 'playing' ? nextAttemptsUsed + 1 : MAX_ATTEMPTS;
    const nextResult = nextStatus === 'won' || nextStatus === 'lost' ? nextStatus : null;
    const nextCompletedAt = nextResult ? now : null;

    const projectedSession = {
      ...session,
      attemptsUsed: nextAttemptsUsed,
      status: nextStatus,
      unlockedClues: nextUnlockedClues,
      result: nextResult,
      completedAt: nextCompletedAt,
    };

    const responsePayload = toDailyGuessResponseDto({
      correct: isCorrect,
      puzzle,
      session: projectedSession,
      player,
    });

    const responseCode = isCorrect
      ? 'GUESS_CORRECT'
      : nextStatus === 'lost'
        ? 'GUESS_LOST'
        : 'GUESS_INCORRECT';

    // 5. Atomic CAS update with state predicates (prevents double attempt consumption)
    const updated = await GameSession.findOneAndUpdate(
      {
        _id: session._id,
        installationIdHash,
        challengeDate: currentChallengeDate,
        mode: 'daily',
        status: 'playing',
        attemptsUsed: session.attemptsUsed,
        'processedRequests.requestId': { $ne: requestId },
        normalizedGuesses: { $ne: normalizedGuess },
      },
      {
        $set: {
          attemptsUsed: nextAttemptsUsed,
          status: nextStatus,
          unlockedClues: nextUnlockedClues,
          result: nextResult,
          completedAt: nextCompletedAt,
        },
        $push: {
          normalizedGuesses: normalizedGuess,
          processedRequests: {
            requestId,
            fingerprint,
            httpStatus: 200,
            responseCode,
            responsePayload,
            createdAt: now,
          },
        },
      },
      {
        returnDocument: 'after',
        runValidators: true,
      }
    ).lean();

    if (updated) {
      return {
        status: 200,
        body: responsePayload,
      };
    }
    // Concurrent update detected; loop and re-evaluate against latest committed state
  }

  throw createAppError(
    409,
    'CONCURRENCY_CONFLICT',
    'Could not process guess due to concurrent updates. Please retry.'
  );
}
