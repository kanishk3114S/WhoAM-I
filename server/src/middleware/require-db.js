import { isDatabaseReady } from '../config/db.js';

export function requireDatabaseReady(req, res, next) {
  if (!isDatabaseReady()) {
    res.status(503).json({
      error: {
        code: 'DATABASE_NOT_READY',
        message: 'Database connection is not ready.',
        requestId: req.requestId || null,
      },
    });
    return;
  }

  next();
}
