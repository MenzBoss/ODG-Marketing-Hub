import mongoose, { Document, Schema } from 'mongoose';

export interface ICampaignSpend extends Document {
  _id: mongoose.Types.ObjectId;
  campaign: mongoose.Types.ObjectId;
  channel: mongoose.Types.ObjectId;
  date: Date;
  amount: number;
  note?: string;
  loggedBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const campaignSpendSchema = new Schema<ICampaignSpend>(
  {
    campaign: {
      type: Schema.Types.ObjectId,
      ref: 'Campaign',
      required: true,
      index: true,
    },
    channel: {
      type: Schema.Types.ObjectId,
      ref: 'Channel',
      required: true,
      index: true,
    },
    date: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    note: {
      type: String,
      trim: true,
    },
    loggedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

campaignSpendSchema.index({ campaign: 1, date: -1 });
campaignSpendSchema.index({ channel: 1, date: -1 });

export const CampaignSpend = mongoose.model<ICampaignSpend>('CampaignSpend', campaignSpendSchema);
