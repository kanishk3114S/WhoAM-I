import mongoose from 'mongoose';
import {
  isValidChallengeDate,
  isValidHttpsUrl,
  isValidTimeZone,
} from '../utils/validation.js';

export const PUZZLE_STATUSES = ['draft', 'approved', 'published', 'archived'];
export const CLUE_DIFFICULTIES = ['hard', 'medium', 'easy'];
export const CLUE_CATEGORIES = [
  'debut_timeline',
  'teams_format',
  'playing_style',
  'tournament_performance',
  'match_performance',
  'career_milestone',
  'team_or_role',
  'notable_event',
  'test_fixture',
];

const clueSourceSchema = new mongoose.Schema(
  {
    sourceId: {
      type: String,
      required: [true, 'sourceId is required'],
      trim: true,
      minlength: [2, 'sourceId must be at least 2 characters'],
      maxlength: [80, 'sourceId must not exceed 80 characters'],
    },
    url: {
      type: String,
      required: [true, 'source url is required'],
      trim: true,
      maxlength: [500, 'source url must not exceed 500 characters'],
      validate: {
        validator: isValidHttpsUrl,
        message: 'Source URL must be a valid https:// URL.',
      },
    },
    title: {
      type: String,
      required: [true, 'source title is required'],
      trim: true,
      minlength: [2, 'source title must be at least 2 characters'],
      maxlength: [200, 'source title must not exceed 200 characters'],
    },
  },
  { _id: false, strict: true }
);

const clueSchema = new mongoose.Schema(
  {
    order: {
      type: Number,
      required: [true, 'clue order is required'],
      enum: {
        values: [1, 2, 3],
        message: 'clue order must be 1, 2, or 3',
      },
    },
    text: {
      type: String,
      required: [true, 'clue text is required'],
      trim: true,
      minlength: [10, 'clue text must be at least 10 characters'],
      maxlength: [280, 'clue text must not exceed 280 characters'],
    },
    category: {
      type: String,
      required: [true, 'clue category is required'],
      enum: {
        values: CLUE_CATEGORIES,
        message: `clue category must be one of: ${CLUE_CATEGORIES.join(', ')}`,
      },
    },
    difficulty: {
      type: String,
      required: [true, 'clue difficulty is required'],
      enum: {
        values: CLUE_DIFFICULTIES,
        message: `clue difficulty must be one of: ${CLUE_DIFFICULTIES.join(', ')}`,
      },
    },
    sourceRefs: {
      type: [clueSourceSchema],
      required: [true, 'clue sourceRefs are required'],
      validate: {
        validator(refs) {
          return Array.isArray(refs) && refs.length >= 1 && refs.length <= 10;
        },
        message: 'Each clue must include between 1 and 10 source references.',
      },
    },
  },
  { _id: false, strict: true }
);

const reviewMetadataSchema = new mongoose.Schema(
  {
    approvedBy: {
      type: String,
      default: null,
      trim: true,
      maxlength: [80, 'approvedBy must not exceed 80 characters'],
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: [500, 'review notes must not exceed 500 characters'],
    },
  },
  { _id: false, strict: true }
);

const dailyPuzzleSchema = new mongoose.Schema(
  {
    puzzleId: {
      type: String,
      required: [true, 'puzzleId is required'],
      unique: true,
      trim: true,
      match: [
        /^puzzle_[a-z0-9_]{2,60}$/,
        'puzzleId must be a stable slug starting with "puzzle_".',
      ],
    },
    challengeDate: {
      type: String,
      required: [true, 'challengeDate is required'],
      unique: true,
      trim: true,
      validate: {
        validator: isValidChallengeDate,
        message: 'challengeDate must be a valid calendar date in YYYY-MM-DD format.',
      },
    },
    timezone: {
      type: String,
      required: true,
      default: 'Asia/Kolkata',
      trim: true,
      validate: {
        validator: isValidTimeZone,
        message: 'timezone must be a valid IANA timezone identifier.',
      },
    },
    playerId: {
      type: String,
      required: [true, 'playerId is required'],
      index: true,
      trim: true,
      match: [
        /^player_[a-z0-9_]{2,60}$/,
        'playerId must reference a valid player slug.',
      ],
    },
    clues: {
      type: [clueSchema],
      required: [true, 'clues are required'],
      validate: {
        validator(clues) {
          if (!Array.isArray(clues) || clues.length !== 3) {
            return false;
          }
          const orders = new Set(clues.map((c) => c?.order));
          return orders.size === 3 && orders.has(1) && orders.has(2) && orders.has(3);
        },
        message: 'DailyPuzzle must contain exactly 3 clues with unique orders 1, 2, and 3.',
      },
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: PUZZLE_STATUSES,
        message: `status must be one of: ${PUZZLE_STATUSES.join(', ')}`,
      },
      default: 'draft',
    },
    review: {
      type: reviewMetadataSchema,
      default: () => ({}),
    },
    publishedAt: {
      type: Date,
      default: null,
    },
  },
  {
    strict: true,
    timestamps: true,
  }
);

dailyPuzzleSchema.index({ status: 1, challengeDate: -1 });

dailyPuzzleSchema.pre('validate', function enforceApprovalBeforePublish() {
  const requiresApproval = ['approved', 'published', 'archived'].includes(this.status);

  if (requiresApproval) {
    const approver = this.review?.approvedBy;
    const approvedAt = this.review?.approvedAt;

    if (typeof approver !== 'string' || approver.trim().length < 2) {
      this.invalidate(
        'review.approvedBy',
        `Puzzle status "${this.status}" requires documented review.approvedBy.`
      );
    }

    if (!(approvedAt instanceof Date) || Number.isNaN(approvedAt.getTime())) {
      this.invalidate(
        'review.approvedAt',
        `Puzzle status "${this.status}" requires a valid review.approvedAt date.`
      );
    }
  }

  if (this.status === 'published') {
    if (!(this.publishedAt instanceof Date) || Number.isNaN(this.publishedAt.getTime())) {
      this.invalidate(
        'publishedAt',
        'Published puzzles require a valid publishedAt timestamp.'
      );
    }
  }
});

export const DailyPuzzle =
  mongoose.models.DailyPuzzle || mongoose.model('DailyPuzzle', dailyPuzzleSchema);
