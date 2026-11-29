import { getDatabaseStatus, isDatabaseReady } from '../config/db.js';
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
    requestId: req.requestId || null,
  });
}

export function getReadiness(req, res) {
  const database = getDatabaseStatus();
  const ready = isDatabaseReady();

  if (!ready) {
    res.status(503).json({
      success: false,
      status: 'not_ready',
      service: 'daily-cricket-api',
      database,
      error: {
        code: 'DATABASE_NOT_READY',
        message: 'Database connection is not ready.',
        requestId: req.requestId || null,
      },
    });
    return;
  }

  res.status(200).json({
    success: true,
    status: 'ready',
    service: 'daily-cricket-api',
    database,
    requestId: req.requestId || null,
  });
}
