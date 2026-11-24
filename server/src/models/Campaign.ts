import mongoose, { Document, Schema } from 'mongoose';

export type CampaignStatus = 'planned' | 'active' | 'paused' | 'completed';

export interface ICampaign extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  channel: mongoose.Types.ObjectId;
  objective: string;
  startDate: Date;
  endDate?: Date;
  budget: number;
  status: CampaignStatus;
  owner: mongoose.Types.ObjectId;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const campaignSchema = new Schema<ICampaign>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    channel: {
      type: Schema.Types.ObjectId,
      ref: 'Channel',
      required: true,
      index: true,
    },
    objective: {
      type: String,
      required: true,
      trim: true,
    },
    startDate: {
      type: Date,
      required: true,
      index: true,
    },
    endDate: {
      type: Date,
    },
    budget: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    status: {
      type: String,
      enum: ['planned', 'active', 'paused', 'completed'],
      default: 'active',
      index: true,
    },
    owner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    notes: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

campaignSchema.index({ channel: 1, status: 1 });
campaignSchema.index({ startDate: -1 });

export const Campaign = mongoose.model<ICampaign>('Campaign', campaignSchema);
