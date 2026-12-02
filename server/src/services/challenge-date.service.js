import { env } from '../config/env.js';
import { isValidTimeZone } from '../utils/validation.js';

export function getChallengeDate(now = new Date(), timeZone = env.challengeTimezone) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new Error('Invalid Date passed to getChallengeDate.');
  }

  if (!isValidTimeZone(timeZone)) {
    throw new Error(`Invalid timezone passed to getChallengeDate: "${timeZone}".`);
  }

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const parts = formatter.formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;

  if (!year || !month || !day) {
    throw new Error('Failed to format canonical challenge date parts.');
  }

  return `${year}-${month}-${day}`;
}
