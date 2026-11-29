import mongoose from 'mongoose';

export const PLAYER_ROLES = ['batter', 'bowler', 'all-rounder', 'wicketkeeper'];
export const PLAYER_FORMATS = ['Test', 'ODI', 'T20I', 'IPL', 'First-Class', 'List A', 'T20'];
export const CONTENT_STATUSES = ['draft', 'review', 'approved'];

const playerSchema = new mongoose.Schema(
  {
    playerId: {
      type: String,
      required: [true, 'playerId is required'],
      unique: true,
      index: true,
      trim: true,
      match: [
        /^player_[a-z0-9_]{2,60}$/,
        'playerId must be a stable slug starting with "player_" (lowercase alphanumeric/underscores).',
      ],
    },
    canonicalName: {
      type: String,
      required: [true, 'canonicalName is required'],
      trim: true,
      minlength: [2, 'canonicalName must be at least 2 characters'],
      maxlength: [100, 'canonicalName must not exceed 100 characters'],
    },
    normalizedName: {
      type: String,
      required: [true, 'normalizedName is required'],
      trim: true,
      lowercase: true,
      minlength: [2, 'normalizedName must be at least 2 characters'],
      maxlength: [100, 'normalizedName must not exceed 100 characters'],
    },
    acceptedAliases: {
      type: [String],
      default: [],
      validate: [
        {
          validator(aliases) {
            if (!Array.isArray(aliases) || aliases.length > 20) {
              return false;
            }
            const seen = new Set();
            for (const raw of aliases) {
              if (typeof raw !== 'string') {
                return false;
              }
              const trimmed = raw.trim();
              if (trimmed.length < 2 || trimmed.length > 100) {
                return false;
              }
              const key = trimmed.toLowerCase();
              if (seen.has(key) || key === this.normalizedName?.trim().toLowerCase()) {
                return false;
              }
              seen.add(key);
            }
            return true;
          },
          message:
            'acceptedAliases must contain at most 20 unique, non-empty strings (2–100 chars) distinct from normalizedName.',
        },
      ],
    },
    country: {
      type: String,
      required: [true, 'country is required'],
      trim: true,
      minlength: [2, 'country must be at least 2 characters'],
      maxlength: [80, 'country must not exceed 80 characters'],
    },
    role: {
      type: String,
      required: [true, 'role is required'],
      enum: {
        values: PLAYER_ROLES,
        message: `role must be one of: ${PLAYER_ROLES.join(', ')}`,
      },
    },
    battingStyle: {
      type: String,
      default: null,
      trim: true,
      maxlength: [60, 'battingStyle must not exceed 60 characters'],
    },
    bowlingStyle: {
      type: String,
      default: null,
      trim: true,
      maxlength: [60, 'bowlingStyle must not exceed 60 characters'],
    },
    formats: {
      type: [String],
      default: [],
      validate: [
        {
          validator(formats) {
            if (!Array.isArray(formats) || formats.length > PLAYER_FORMATS.length) {
              return false;
            }
            const seen = new Set();
            for (const fmt of formats) {
              if (!PLAYER_FORMATS.includes(fmt) || seen.has(fmt)) {
                return false;
              }
              seen.add(fmt);
            }
            return true;
          },
          message: `formats must contain unique values from: ${PLAYER_FORMATS.join(', ')}`,
        },
      ],
    },
    debutYear: {
      type: Number,
      default: null,
      validate: {
        validator(val) {
          if (val === null || val === undefined) {
            return true;
          }
          return Number.isInteger(val) && val >= 1877 && val <= 2100;
        },
        message: 'debutYear must be an integer between 1877 and 2100.',
      },
    },
    retired: {
      type: Boolean,
      default: false,
    },
    profileSummary: {
      type: String,
      default: '',
      trim: true,
      maxlength: [280, 'profileSummary must not exceed 280 characters'],
    },
    sourceRefs: {
      type: [String],
      default: [],
      validate: {
        validator(refs) {
          if (!Array.isArray(refs) || refs.length > 20) {
            return false;
          }
          return refs.every(
            (ref) => typeof ref === 'string' && ref.trim().length >= 2 && ref.trim().length <= 100
          );
        },
        message: 'sourceRefs must contain at most 20 non-empty reference strings.',
      },
    },
    contentStatus: {
      type: String,
      required: true,
      enum: {
        values: CONTENT_STATUSES,
        message: `contentStatus must be one of: ${CONTENT_STATUSES.join(', ')}`,
      },
      default: 'draft',
    },
  },
  {
    strict: true,
    timestamps: true,
  }
);

export const Player = mongoose.models.Player || mongoose.model('Player', playerSchema);
