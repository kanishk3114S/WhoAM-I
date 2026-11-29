import { getDatabaseStatus } from '../config/db.js';
import { env } from '../config/env.js';

export function getHealth(req, res) {
  res.status(200).json({
    success: true,
    status: 'ok',
    message: 'Daily Cricket API is running',
    service: 'daily-cricket-api',
    database: getDatabaseStatus(),
    environment: env.nodeEnv,
    timezone: env.challengeTimezone,
  });
}
