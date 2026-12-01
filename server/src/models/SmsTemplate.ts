import mongoose, { Document, Schema } from 'mongoose';

export type SmsTemplateCategory =
  | 'Follow-up'
  | 'Quotation'
  | 'Appointment'
  | 'Onboarding'
  | 'Promotion'
  | 'General';

export const SMS_TEMPLATE_CATEGORIES: SmsTemplateCategory[] = [
  'Follow-up',
  'Quotation',
  'Appointment',
  'Onboarding',
  'Promotion',
  'General',
];

export interface ISmsTemplate extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  category: SmsTemplateCategory;
  body: string;
  isDefault: boolean;
  createdBy?: mongoose.Types.ObjectId | null;
  updatedBy?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export const DEFAULT_SMS_TEMPLATES: Array<{
  name: string;
  category: SmsTemplateCategory;
  body: string;
  isDefault: boolean;
}> = [
  {
    name: 'Quick follow-up',
    category: 'Follow-up',
    body: 'Hello, thank you for contacting ODG Solutions. Let us know a good time to chat or schedule a quick demo.',
    isDefault: true,
  },
  {
    name: 'Quotation sent',
    category: 'Quotation',
    body: 'Hello, we have sent over your quotation from ODG Solutions. Please reply or call us if you have any questions.',
    isDefault: true,
  },
  {
    name: 'Demo / installation',
    category: 'Appointment',
    body: 'Hello, this is a friendly reminder from ODG Solutions about your upcoming demo or installation session. We look forward to speaking with you.',
    isDefault: true,
  },
  {
    name: 'Thank you',
    category: 'Onboarding',
    body: 'Thank you for choosing ODG Solutions! We truly appreciate your trust and business. Please reach out anytime if you need assistance.',
    isDefault: true,
  },
];

const smsTemplateSchema = new Schema<ISmsTemplate>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 60,
    },
    category: {
      type: String,
      enum: SMS_TEMPLATE_CATEGORIES,
      default: 'General',
    },
    body: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 918,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

smsTemplateSchema.index({ createdAt: 1 });
smsTemplateSchema.index({ category: 1 });

export const SmsTemplate = mongoose.model<ISmsTemplate>('SmsTemplate', smsTemplateSchema);
