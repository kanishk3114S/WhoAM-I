import { startDailySession, submitDailyGuess } from '../services/game.service.js';
import {
  validateGuessDailyBody,
  validateStartDailyBody,
} from '../validators/game.validator.js';

export function createGameController({ nowProvider = () => new Date() } = {}) {
  return {
    async startDaily(req, res, next) {
      try {
        const { installationId } = validateStartDailyBody(req.body);
        const result = await startDailySession({
          installationId,
          now: nowProvider(),
        });
        res.status(200).json(result);
      } catch (error) {
        next(error);
      }
    },

    async guessDaily(req, res, next) {
      try {
        const { installationId, sessionId, requestId, normalizedGuess } =
          validateGuessDailyBody(req.body);
        const result = await submitDailyGuess({
          installationId,
          sessionId,
          requestId,
          normalizedGuess,
          now: nowProvider(),
        });
        res.status(result.status).json(result.body);
      } catch (error) {
        next(error);
      }
    },
  };
}
