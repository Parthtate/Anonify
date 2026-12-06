import mongoose, { Schema, Document } from 'mongoose';
import { DEFAULT_ROLE, ROLES, type Role } from '@/lib/prompts';

export interface Message extends Document {
  content: string;
  createdAt: Date;
}

const MessageSchema: Schema<Message> = new mongoose.Schema({
  content: {
    type: String,
    required: true,
  },
  createdAt: {
    type: Date,
    required: true,
    default: Date.now,
  },
});

export interface User extends Document {
  username: string;
  email: string;
  password: string;
  verifyCode: string;
  verifyCodeExpiry: Date; 
  isVerified: boolean;
  isAcceptingMessages: boolean;
  /** Decides which starter prompts a visitor is offered. Owner-set, never inferred. */
  role: Role;
  messages: Message[];
  /** When the account holder affirmed they are 18 or older. Absent on accounts created
   *  before the gate existed. */
  ageConfirmedAt?: Date;
  /** SHA-256 of the password-reset token — the raw token only ever exists in the email. */
  resetTokenHash?: string;
  resetTokenExpiry?: Date;
}

// Updated User schema
const UserSchema: Schema<User> = new mongoose.Schema({
  username: {
    type: String,
    required: [true, 'Username is required'],
    trim: true,
    unique: true,
  },
  email: {
    type: String,
    required: [true, 'Email is required'],
    unique: true,
    // Stored lowercase without surrounding space, because every lookup normalises
    // the same way. Without this, an address typed with a capital letter is written
    // verbatim and then never found again — which silently broke password resets,
    // sign-in by email, and the duplicate-account check (`unique` is case-sensitive
    // too, so Me@x.com and me@x.com could both register).
    lowercase: true,
    trim: true,
    match: [/.+\@.+\..+/, 'Please use a valid email address'],
  },
  password: {
    type: String,
    required: [true, 'Password is required'],
  },
  verifyCode: {
    type: String,
    required: [true, 'Verify Code is required'],
  },
  verifyCodeExpiry: {
    type: Date,
    required: [true, 'Verify Code Expiry is required'],
  },
  isVerified: {
    type: Boolean,
    default: false,
  },
  isAcceptingMessages: {
    type: Boolean,
    default: true,
  },
  role: {
    type: String,
    // Constrained here as well as in the route, so a stray write cannot put a value
    // in that promptsFor() would silently fall back on.
    enum: ROLES,
    default: DEFAULT_ROLE,
  },
  messages: [MessageSchema],
  ageConfirmedAt: {
    type: Date,
  },
  resetTokenHash: {
    type: String,
    index: true,
  },
  resetTokenExpiry: {
    type: Date,
  },
});

const UserModel =
  (mongoose.models.User as mongoose.Model<User>) ||
  mongoose.model<User>('User', UserSchema);

export default UserModel;
