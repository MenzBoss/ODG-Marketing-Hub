import mongoose, { Document, Schema } from 'mongoose';

export interface IPipelineStage {
  name: string;
  order: number;
  color: string;
  isQualifiedStage: boolean;
  isWonStage: boolean;
  isLostStage: boolean;
}

export interface IReportPreset {
  id: string;
  name: string;
  reportType: string;
  filters: Record<string, unknown>;
  createdBy: string;
  createdAt: Date;
}

export interface ISetting extends Document {
  key: string;
  companyName: string;
  companyTagline: string;
  currencyCode: string;
  currencySymbol: string;
  timezone: string;
  staleLeadDays: number;
  smsSenderId: string;
  smsTemplatesSeeded?: boolean;
  pipelineStages: IPipelineStage[];
  serviceTypes: string[];
  lossReasons: string[];
  reportPresets: IReportPreset[];
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

export const DEFAULT_PIPELINE_STAGES: IPipelineStage[] = [
  { name: 'New Enquiry', order: 1, color: '#3b82f6', isQualifiedStage: false, isWonStage: false, isLostStage: false },
  { name: 'Contacted', order: 2, color: '#FF7518', isQualifiedStage: false, isWonStage: false, isLostStage: false },
  { name: 'Proposal / Negotiation', order: 3, color: '#8b5cf6', isQualifiedStage: true, isWonStage: false, isLostStage: false },
  { name: 'Won (Converted)', order: 4, color: '#10b981', isQualifiedStage: true, isWonStage: true, isLostStage: false },
  { name: 'Lost', order: 5, color: '#ef4444', isQualifiedStage: false, isWonStage: false, isLostStage: true },
];

export const DEFAULT_SERVICE_TYPES = [
  'Vehicle Tracking',
  'Fleet Management',
  'IT Support',
  'Networking',
  'Software/Other',
];

export const DEFAULT_LOSS_REASONS = [
  'Price',
  'Competitor',
  'No Response',
  'Not Ready',
  'Other',
];

const settingSchema = new Schema<ISetting>(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
      index: true,
    },
    companyName: {
      type: String,
      default: 'ODG Solutions & Tracking Hub',
    },
    companyTagline: {
      type: String,
      default: 'GPS Vehicle Tracking & Enterprise IT Support Services',
    },
    currencyCode: {
      type: String,
      default: 'GHS',
    },
    currencySymbol: {
      type: String,
      default: '₵',
    },
    timezone: {
      type: String,
      default: 'UTC',
    },
    staleLeadDays: {
      type: Number,
      default: 7,
    },
    smsSenderId: {
      type: String,
      default: 'ODGHub',
      trim: true,
      maxlength: 11,
    },
    smsTemplatesSeeded: {
      type: Boolean,
      default: false,
    },
    pipelineStages: {
      type: [
        {
          name: { type: String, required: true },
          order: { type: Number, required: true },
          color: { type: String, default: '#3b82f6' },
          isQualifiedStage: { type: Boolean, default: false },
          isWonStage: { type: Boolean, default: false },
          isLostStage: { type: Boolean, default: false },
        },
      ],
      default: DEFAULT_PIPELINE_STAGES,
    },
    serviceTypes: {
      type: [String],
      default: DEFAULT_SERVICE_TYPES,
    },
    lossReasons: {
      type: [String],
      default: DEFAULT_LOSS_REASONS,
    },
    reportPresets: {
      type: [
        {
          id: { type: String, required: true },
          name: { type: String, required: true },
          reportType: { type: String, required: true },
          filters: { type: Schema.Types.Mixed, default: {} },
          createdBy: { type: String },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

export const Setting = mongoose.model<ISetting>('Setting', settingSchema);
