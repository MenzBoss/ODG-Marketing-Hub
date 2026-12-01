import mongoose, { Document, Schema } from 'mongoose';

export type SmsStatus = 'sent' | 'simulated' | 'failed';
export type SmsMode = 'live' | 'sandbox';
export type SmsSendType = 'single' | 'bulk';
export type SmsEncoding = 'GSM-7' | 'Unicode';

export interface ISmsMessage extends Document {
  _id: mongoose.Types.ObjectId;
  lead?: mongoose.Types.ObjectId | null;
  recipientName: string;
  recipientPhone: string;
  msisdn: string;
  senderId: string;
  content: string;
  segments: number;
  encoding: SmsEncoding;
  sendType: SmsSendType;
  batchId?: string | null;
  provider: 'hubtel';
  mode: SmsMode;
  status: SmsStatus;
  providerMessageId?: string | null;
  providerStatus?: number | null;
  providerStatusDescription?: string | null;
  providerRate?: number | null;
  networkId?: string | null;
  sentBy: mongoose.Types.ObjectId;
  activityId?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const smsMessageSchema = new Schema<ISmsMessage>(
  {
    lead: {
      type: Schema.Types.ObjectId,
      ref: 'Lead',
      default: null,
      index: true,
    },
    recipientName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    recipientPhone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    msisdn: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    senderId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 11,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    segments: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    encoding: {
      type: String,
      enum: ['GSM-7', 'Unicode'],
      default: 'GSM-7',
    },
    sendType: {
      type: String,
      enum: ['single', 'bulk'],
      default: 'single',
      index: true,
    },
    batchId: {
      type: String,
      default: null,
      index: true,
    },
    provider: {
      type: String,
      enum: ['hubtel'],
      default: 'hubtel',
    },
    mode: {
      type: String,
      enum: ['live', 'sandbox'],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['sent', 'simulated', 'failed'],
      required: true,
      index: true,
    },
    providerMessageId: {
      type: String,
      default: null,
    },
    providerStatus: {
      type: Number,
      default: null,
    },
    providerStatusDescription: {
      type: String,
      default: null,
    },
    providerRate: {
      type: Number,
      default: null,
    },
    networkId: {
      type: String,
      default: null,
    },
    sentBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    activityId: {
      type: Schema.Types.ObjectId,
      ref: 'Activity',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

smsMessageSchema.index({ createdAt: -1 });
smsMessageSchema.index({ lead: 1, createdAt: -1 });
smsMessageSchema.index({ sentBy: 1, createdAt: -1 });

export const SmsMessage = mongoose.model<ISmsMessage>('SmsMessage', smsMessageSchema);
