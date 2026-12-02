export function formatChallengeDate(challengeDate) {
  if (typeof challengeDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(challengeDate)) {
    return null;
  }

  const [year, month, day] = challengeDate.split('-').map(Number);
  const utcMidnight = new Date(Date.UTC(year, month - 1, day));

  try {
    const formatted = new Intl.DateTimeFormat(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(utcMidnight);
    return `${formatted} · IST`;
  } catch {
    return `${challengeDate} · IST`;
  }
}
