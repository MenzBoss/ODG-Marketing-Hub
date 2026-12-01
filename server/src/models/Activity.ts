import mongoose, { Document, Schema } from 'mongoose';

export type ActivityType =
  | 'call'
  | 'sms'
  | 'whatsapp'
  | 'email'
  | 'meeting'
  | 'demo'
  | 'site_visit'
  | 'quotation_sent'
  | 'note';

export interface IActivity extends Document {
  _id: mongoose.Types.ObjectId;
  lead: mongoose.Types.ObjectId;
  type: ActivityType;
  subject: string;
  description?: string;
  outcome?: string;
  performedAt: Date;
  performedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const activitySchema = new Schema<IActivity>(
  {
    lead: {
      type: Schema.Types.ObjectId,
      ref: 'Lead',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        'call',
        'sms',
        'whatsapp',
        'email',
        'meeting',
        'demo',
        'site_visit',
        'quotation_sent',
        'note',
      ],
      required: true,
      index: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
    },
    outcome: {
      type: String,
      trim: true,
    },
    performedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    performedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

activitySchema.index({ lead: 1, performedAt: -1 });
activitySchema.index({ performedBy: 1, performedAt: -1 });

export const Activity = mongoose.model<IActivity>('Activity', activitySchema);
