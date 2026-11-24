import mongoose, { Document, Schema } from 'mongoose';

export type TargetPeriodType = 'monthly' | 'quarterly';
export type TargetScope = 'overall' | 'channel' | 'officer';

export interface ITarget extends Document {
  _id: mongoose.Types.ObjectId;
  periodType: TargetPeriodType;
  year: number;
  month?: number | null;
  quarter?: number | null;
  scope: TargetScope;
  channel?: mongoose.Types.ObjectId | null;
  officer?: mongoose.Types.ObjectId | null;
  totalLeadsTarget: number;
  qualifiedLeadsTarget: number;
  wonLeadsTarget: number;
  revenueTarget: number;
  conversionRateTarget: number;
  cplTarget: number;
  notes?: string;
  updatedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const targetSchema = new Schema<ITarget>(
  {
    periodType: {
      type: String,
      enum: ['monthly', 'quarterly'],
      required: true,
      default: 'monthly',
      index: true,
    },
    year: {
      type: Number,
      required: true,
      index: true,
    },
    month: {
      type: Number,
      min: 1,
      max: 12,
      default: null,
    },
    quarter: {
      type: Number,
      min: 1,
      max: 4,
      default: null,
    },
    scope: {
      type: String,
      enum: ['overall', 'channel', 'officer'],
      required: true,
      default: 'overall',
      index: true,
    },
    channel: {
      type: Schema.Types.ObjectId,
      ref: 'Channel',
      default: null,
      index: true,
    },
    officer: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    totalLeadsTarget: {
      type: Number,
      default: 0,
      min: 0,
    },
    qualifiedLeadsTarget: {
      type: Number,
      default: 0,
      min: 0,
    },
    wonLeadsTarget: {
      type: Number,
      default: 0,
      min: 0,
    },
    revenueTarget: {
      type: Number,
      default: 0,
      min: 0,
    },
    conversionRateTarget: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    cplTarget: {
      type: Number,
      default: 0,
      min: 0,
    },
    notes: {
      type: String,
      trim: true,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

targetSchema.index(
  {
    periodType: 1,
    year: 1,
    month: 1,
    quarter: 1,
    scope: 1,
    channel: 1,
    officer: 1,
  },
  { unique: true }
);

export const Target = mongoose.model<ITarget>('Target', targetSchema);
