import mongoose, { Schema, Document } from 'mongoose';

export type HazardStatus = 'Open' | 'Investigating' | 'Verified' | 'Resolved';

export const HAZARD_STATUSES: HazardStatus[] = ['Open', 'Investigating', 'Verified', 'Resolved'];

export interface IStatusHistoryEntry {
  status: HazardStatus;
  note?: string;
  changedBy?: mongoose.Types.ObjectId;
  changedAt: Date;
}

export interface IHazardReport extends Document {
  type: string;
  location: {
    lat: number;
    lng: number;
  };
  severity: number;
  description: string;
  reportedBy: mongoose.Types.ObjectId;
  timestamp: Date;
  imageUrl?: string;
  verified: boolean;
  verificationStatus: 'unverified' | 'ai-verified' | 'admin-verified' | 'declined';
  declineReason?: string;
  verifiedBy?: mongoose.Types.ObjectId;
  verifiedAt?: Date;
  status: HazardStatus;
  statusHistory: mongoose.Types.DocumentArray<IStatusHistoryEntry>;
  createdAt: Date;
  updatedAt: Date;
}

const HazardReportSchema: Schema = new Schema({
  type: {
    type: String,
    required: [true, 'Hazard type is required'],
    enum: ['Oil Spill', 'Debris', 'Pollution', 'Other'],
  },
  location: {
    lat: {
      type: Number,
      required: [true, 'Latitude is required'],
      min: -90,
      max: 90,
    },
    lng: {
      type: Number,
      required: [true, 'Longitude is required'],
      min: -180,
      max: 180,
    },
  },
  severity: {
    type: Number,
    required: [true, 'Severity is required'],
    min: 1,
    max: 10,
  },
  description: {
    type: String,
    default: '',
  },
  reportedBy: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  timestamp: {
    type: Date,
    default: Date.now,
  },
  imageUrl: {
    type: String,
    default: '',
  },
  verified: {
    type: Boolean,
    default: false,
  },
  verificationStatus: {
    type: String,
    enum: ['unverified', 'ai-verified', 'admin-verified', 'declined'],
    default: 'unverified',
  },
  declineReason: {
    type: String,
    default: '',
  },
  verifiedBy: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  verifiedAt: {
    type: Date,
    default: null,
  },
  status: {
    type: String,
    enum: HAZARD_STATUSES,
    default: 'Open',
    index: true,
  },
  statusHistory: {
    type: [
      {
        status: {
          type: String,
          enum: HAZARD_STATUSES,
          required: true,
        },
        note: { type: String, default: '' },
        changedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
        changedAt: { type: Date, default: Date.now },
      },
    ],
    default: [],
  },
}, {
  timestamps: true,
});

export default mongoose.model<IHazardReport>('HazardReport', HazardReportSchema);

