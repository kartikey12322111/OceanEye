import mongoose, { Document, Schema } from 'mongoose';

export interface IGovernmentAlert extends Document {
  title: string;
  type: 'weather' | 'tsunami' | 'earthquake';
  source: string;
  severity: string;
  description: string;
  location: string;
  coordinates?: {
    lat: number;
    lng: number;
  };
  expiresAt?: Date;
  instruction?: string;
  createdAt: Date;
}

const governmentAlertSchema = new Schema<IGovernmentAlert>(
  {
    title: { type: String, required: true },
    type: { type: String, enum: ['weather', 'tsunami', 'earthquake'], required: true },
    source: { type: String, default: 'OceanGuard Admin' },
    severity: { type: String, required: true },
    description: { type: String, required: true },
    location: { type: String, required: true },
    coordinates: {
      lat: { type: Number },
      lng: { type: Number },
    },
    expiresAt: { type: Date },
    instruction: { type: String },
  },
  { timestamps: true }
);

export default mongoose.model<IGovernmentAlert>('GovernmentAlert', governmentAlertSchema);
