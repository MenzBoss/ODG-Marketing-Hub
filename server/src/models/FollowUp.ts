import mongoose, { Document, Schema } from 'mongoose';

export type FollowUpType =
  | 'call'
  | 'whatsapp'
  | 'email'
  | 'meeting'
  | 'demo'
  | 'site_visit'
  | 'other';

export type FollowUpStatus = 'pending' | 'completed' | 'cancelled';

export interface IFollowUp extends Document {
  _id: mongoose.Types.ObjectId;
  lead: mongoose.Types.ObjectId;
  assignedTo: mongoose.Types.ObjectId;
  dueDate: Date;
  type: FollowUpType;
  priority: 'Low' | 'Medium' | 'High';
  title: string;
  notes?: string;
  status: FollowUpStatus;
  completedAt?: Date | null;
  outcomeNote?: string | null;
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const followUpSchema = new Schema<IFollowUp>(
  {
    lead: {
      type: Schema.Types.ObjectId,
      ref: 'Lead',
      required: true,
      index: true,
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    dueDate: {
      type: Date,
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['call', 'whatsapp', 'email', 'meeting', 'demo', 'site_visit', 'other'],
      default: 'call',
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High'],
      default: 'Medium',
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    notes: {
      type: String,
      trim: true,
    },
    status: {
      type: String,
      enum: ['pending', 'completed', 'cancelled'],
      default: 'pending',
      index: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    outcomeNote: {
      type: String,
      trim: true,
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

followUpSchema.index({ assignedTo: 1, status: 1, dueDate: 1 });
followUpSchema.index({ status: 1, dueDate: 1 });

export const FollowUp = mongoose.model<IFollowUp>('FollowUp', followUpSchema);
