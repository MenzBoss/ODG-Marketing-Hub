import mongoose, { Document, Schema } from 'mongoose';

export type LeadPriority = 'Low' | 'Medium' | 'High';

export interface IStageHistoryEntry {
  fromStage: string | null;
  toStage: string;
  changedBy: mongoose.Types.ObjectId;
  changedByName: string;
  changedAt: Date;
  durationInPreviousStageDays: number;
  note?: string;
}

export interface ILead extends Document {
  _id: mongoose.Types.ObjectId;
  leadNumber: string;
  contactName: string;
  company?: string;
  phone: string;
  email?: string;
  location?: string;
  serviceInterest: string;
  channel: mongoose.Types.ObjectId;
  campaign?: mongoose.Types.ObjectId | null;
  assignedTo?: mongoose.Types.ObjectId | null;
  estimatedValue: number;
  actualValue: number;
  priority: LeadPriority;
  stage: string;
  lossReason?: string | null;
  lossNote?: string | null;
  tags: string[];
  notes?: string;
  stageHistory: IStageHistoryEntry[];
  qualifiedAt?: Date | null;
  wonAt?: Date | null;
  lostAt?: Date | null;
  lastContactAt?: Date | null;
  nextFollowUpAt?: Date | null;
  isDeleted: boolean;
  deletedAt?: Date | null;
  deletedBy?: mongoose.Types.ObjectId | null;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const stageHistorySchema = new Schema<IStageHistoryEntry>(
  {
    fromStage: { type: String, default: null },
    toStage: { type: String, required: true },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    changedByName: { type: String, required: true },
    changedAt: { type: Date, default: Date.now },
    durationInPreviousStageDays: { type: Number, default: 0 },
    note: { type: String, trim: true },
  },
  { _id: false }
);

const leadSchema = new Schema<ILead>(
  {
    leadNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    contactName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    company: {
      type: String,
      trim: true,
      maxlength: 160,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      index: true,
    },
    location: {
      type: String,
      trim: true,
    },
    serviceInterest: {
      type: String,
      required: true,
      default: 'Vehicle Tracking',
      index: true,
    },
    channel: {
      type: Schema.Types.ObjectId,
      ref: 'Channel',
      required: true,
      index: true,
    },
    campaign: {
      type: Schema.Types.ObjectId,
      ref: 'Campaign',
      default: null,
      index: true,
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    estimatedValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    actualValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      default: 'Medium',
      index: true,
    },
    stage: {
      type: String,
      default: 'New Enquiry',
      index: true,
    },
    lossReason: {
      type: String,
      default: null,
    },
    lossNote: {
      type: String,
      default: null,
    },
    tags: {
      type: [String],
      default: [],
    },
    notes: {
      type: String,
      trim: true,
    },
    stageHistory: {
      type: [stageHistorySchema],
      default: [],
    },
    qualifiedAt: {
      type: Date,
      default: null,
      index: true,
    },
    wonAt: {
      type: Date,
      default: null,
      index: true,
    },
    lostAt: {
      type: Date,
      default: null,
    },
    lastContactAt: {
      type: Date,
      default: null,
      index: true,
    },
    nextFollowUpAt: {
      type: Date,
      default: null,
      index: true,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: {
      type: Date,
      default: null,
    },
    deletedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

leadSchema.index({ isDeleted: 1, createdAt: -1 });
leadSchema.index({ isDeleted: 1, channel: 1, createdAt: -1 });
leadSchema.index({ isDeleted: 1, stage: 1 });
leadSchema.index({ isDeleted: 1, assignedTo: 1, stage: 1 });
leadSchema.index({ isDeleted: 1, campaign: 1 });

export const Lead = mongoose.model<ILead>('Lead', leadSchema);
