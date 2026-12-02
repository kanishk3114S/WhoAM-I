import { Router } from 'express';
import { createGameController } from '../controllers/game.controller.js';
import { requireDatabaseReady } from '../middleware/require-db.js';

export function createGameRouter({ nowProvider = () => new Date() } = {}) {
  const router = Router();
  const controller = createGameController({ nowProvider });

  router.post('/daily/start', requireDatabaseReady, controller.startDaily);
  router.post('/daily/guess', requireDatabaseReady, controller.guessDaily);

  return router;
}

export default createGameRouter();
