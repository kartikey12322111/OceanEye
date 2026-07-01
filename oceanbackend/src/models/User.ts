import mongoose, { Schema, Document } from 'mongoose';
import bcrypt from 'bcryptjs';

export interface IUser extends Document {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role: 'user' | 'admin';
  isActive: boolean;
  isVerified: boolean;
  // SHA-256 hashes of currently-valid refresh tokens (one entry per logged-in
  // device/session). Stored hashed so a DB leak can't be replayed.
  refreshTokens: string[];
  emailVerificationToken?: string;
  emailVerificationExpires?: Date;
  passwordResetToken?: string;
  passwordResetExpires?: Date;
  location?: {
    type: string;
    coordinates: number[];
  };
  bookmarks: mongoose.Types.ObjectId[];
  preferences: {
    emailAlerts: boolean;
    browserAlerts: boolean;
    proximityRadiusKm: number;
  };
  createdAt: Date;
  comparePassword(candidatePassword: string): Promise<boolean>;
}

const UserSchema: Schema = new Schema({
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true,
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    lowercase: true,
    trim: true,
    match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
    minlength: [6, 'Password must be at least 6 characters'],
    select: false,
  },
  phone: {
    type: String,
    required: false,
    validate: {
      validator: function(v: string) {
        if (!v) return true; 
        return /^\+?[\d\s\-()]+$/.test(v); 
      },
      message: 'Please provide a valid phone number'
    }
  },
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user',
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  isVerified: {
    type: Boolean,
    default: false,
  },
  // All token fields are select:false so they never leak through generic reads.
  refreshTokens: {
    type: [String],
    default: [],
    select: false,
  },
  emailVerificationToken: { type: String, select: false },
  emailVerificationExpires: { type: Date, select: false },
  passwordResetToken: { type: String, select: false },
  passwordResetExpires: { type: Date, select: false },
  location: {
    type: {
      type: String,
      enum: ['Point'],
      required: false
    },
    coordinates: {
      type: [Number],
      required: false
    }
  },
  bookmarks: [{
    type: Schema.Types.ObjectId,
    ref: 'HazardReport',
    default: [],
  }],
  preferences: {
    emailAlerts: { type: Boolean, default: true },
    browserAlerts: { type: Boolean, default: true },
    proximityRadiusKm: { type: Number, default: 10, min: 1, max: 500 },
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

UserSchema.index({ location: '2dsphere' });

UserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password as string, 12);
  next();
});

UserSchema.methods.comparePassword = async function (candidatePassword: string): Promise<boolean> {
  return await bcrypt.compare(candidatePassword, this.password);
};

export default mongoose.model<IUser>('User', UserSchema);

