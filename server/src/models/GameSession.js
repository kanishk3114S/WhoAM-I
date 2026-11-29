import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { isValidChallengeDate } from '../utils/validation.js';

export const SESSION_MODES = ['daily', 'practice'];
export const SESSION_STATUSES = ['playing', 'won', 'lost', 'expired'];
export const SESSION_RESULTS = ['won', 'lost'];
export const MAX_PROCESSED_REQUESTS = 10;

const processedRequestSchema = new mongoose.Schema(
  {
    requestId: {
      type: String,
      required: [true, 'processed requestId is required'],
      trim: true,
      minlength: [8, 'processed requestId must be at least 8 characters'],
      maxlength: [100, 'processed requestId must not exceed 100 characters'],
    },
    responseCode: {
      type: String,
      required: [true, 'processed responseCode is required'],
      trim: true,
      maxlength: [60, 'processed responseCode must not exceed 60 characters'],
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false, strict: true }
);

const gameSessionSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: [true, 'sessionId is required'],
      unique: true,
      trim: true,
      default: () => crypto.randomUUID(),
      minlength: [16, 'sessionId must be at least 16 characters'],
      maxlength: [100, 'sessionId must not exceed 100 characters'],
    },
    installationIdHash: {
      type: String,
      required: [true, 'installationIdHash is required'],
      trim: true,
      lowercase: true,
      match: [
        /^[a-f0-9]{64}$/,
        'installationIdHash must be a 64-character SHA-256 hex digest (never a raw installation ID).',
      ],
    },
    challengeDate: {
      type: String,
      required: [true, 'challengeDate is required'],
      trim: true,
      validate: {
        validator: isValidChallengeDate,
        message: 'challengeDate must be a valid calendar date in YYYY-MM-DD format.',
      },
    },
    mode: {
      type: String,
      required: true,
      enum: {
        values: SESSION_MODES,
        message: `mode must be one of: ${SESSION_MODES.join(', ')}`,
      },
      default: 'daily',
    },
    attemptsUsed: {
      type: Number,
      required: true,
      default: 0,
      validate: {
        validator: (val) => Number.isInteger(val) && val >= 0 && val <= 3,
        message: 'attemptsUsed must be an integer between 0 and 3.',
      },
    },
    normalizedGuesses: {
      type: [String],
      default: [],
      validate: {
        validator(guesses) {
          if (!Array.isArray(guesses) || guesses.length > 3) {
            return false;
          }
          const seen = new Set();
          for (const raw of guesses) {
            if (typeof raw !== 'string') {
              return false;
            }
            const normalized = raw.trim().toLowerCase();
            if (normalized.length < 1 || normalized.length > 100 || seen.has(normalized)) {
              return false;
            }
            seen.add(normalized);
          }
          return true;
        },
        message:
          'normalizedGuesses must contain at most 3 unique, non-empty normalized strings.',
      },
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: SESSION_STATUSES,
        message: `status must be one of: ${SESSION_STATUSES.join(', ')}`,
      },
      default: 'playing',
    },
    unlockedClues: {
      type: Number,
      required: true,
      default: 1,
      validate: {
        validator: (val) => Number.isInteger(val) && val >= 1 && val <= 3,
        message: 'unlockedClues must be an integer between 1 and 3.',
      },
    },
    processedRequests: {
      type: [processedRequestSchema],
      default: [],
      validate: {
        validator(entries) {
          if (!Array.isArray(entries) || entries.length > MAX_PROCESSED_REQUESTS) {
            return false;
          }
          const seen = new Set();
          for (const entry of entries) {
            if (!entry?.requestId || seen.has(entry.requestId)) {
              return false;
            }
            seen.add(entry.requestId);
          }
          return true;
        },
        message: `processedRequests must contain at most ${MAX_PROCESSED_REQUESTS} unique requestId entries.`,
      },
    },
    result: {
      type: String,
      default: null,
      validate: {
        validator: (val) => val === null || SESSION_RESULTS.includes(val),
        message: 'result must be "won", "lost", or null.',
      },
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    strict: true,
    timestamps: true,
  }
);

gameSessionSchema.index(
  { installationIdHash: 1, challengeDate: 1, mode: 1 },
  { unique: true }
);

export const GameSession =
  mongoose.models.GameSession || mongoose.model('GameSession', gameSessionSchema);
