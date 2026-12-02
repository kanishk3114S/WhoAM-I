const MAX_ATTEMPTS = 3;

function toPublicClue(clue) {
  return {
    order: clue.order,
    text: clue.text,
    difficulty: clue.difficulty,
  };
}

function toSafePlayerReveal(player) {
  return {
    canonicalName: player.canonicalName,
    country: player.country,
    role: player.role,
    profileSummary: player.profileSummary || '',
  };
}

export function toDailyStartResponseDto({ puzzle, session, player }) {
  const isCompleted = session.status === 'won' || session.status === 'lost';
  const visibleClueLimit = isCompleted ? MAX_ATTEMPTS : session.unlockedClues;

  const clues = [...puzzle.clues]
    .sort((a, b) => a.order - b.order)
    .filter((clue) => clue.order <= visibleClueLimit)
    .map(toPublicClue);

  return {
    challengeDate: puzzle.challengeDate,
    timezone: puzzle.timezone,
    puzzleId: puzzle.puzzleId,
    sessionId: session.sessionId,
    mode: session.mode,
    status: session.status,
    attemptsUsed: session.attemptsUsed,
    attemptsRemaining: Math.max(0, MAX_ATTEMPTS - session.attemptsUsed),
    unlockedClues: isCompleted ? MAX_ATTEMPTS : session.unlockedClues,
    clues,
    playerReveal: isCompleted ? toSafePlayerReveal(player) : null,
  };
}

export function toDailyGuessResponseDto({ correct, puzzle, session, player }) {
  const isCompleted = session.status === 'won' || session.status === 'lost';
  const sortedClues = [...puzzle.clues].sort((a, b) => a.order - b.order);

  const base = {
    correct: Boolean(correct),
    status: session.status,
    attemptsUsed: session.attemptsUsed,
    attemptsRemaining: Math.max(0, MAX_ATTEMPTS - session.attemptsUsed),
    unlockedClues: session.unlockedClues,
  };

  if (isCompleted) {
    return {
      ...base,
      clues: sortedClues.map(toPublicClue),
      playerReveal: toSafePlayerReveal(player),
    };
  }

  const newlyUnlocked = sortedClues.find((clue) => clue.order === session.unlockedClues);
  return {
    ...base,
    newlyUnlockedClue: newlyUnlocked ? toPublicClue(newlyUnlocked) : null,
    playerReveal: null,
  };
}
