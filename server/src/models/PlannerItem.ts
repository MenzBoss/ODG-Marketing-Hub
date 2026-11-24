import mongoose, { Document, Schema } from 'mongoose';

export type PlannerItemType = 'content' | 'meeting';

export type PlannerStatus = 'planned' | 'in_progress' | 'completed' | 'cancelled';

export type ContentFormat =
  | 'post'
  | 'reel_video'
  | 'story'
  | 'carousel'
  | 'blog_article'
  | 'newsletter'
  | 'ad_creative'
  | 'broadcast';

export type MeetingType =
  | 'client_demo'
  | 'sales_pitch'
  | 'team_sync'
  | 'onboarding'
  | 'partner'
  | 'other';

export interface IPlannerItem extends Document {
  itemType: PlannerItemType;
  title: string;
  description?: string;
  scheduledAt: Date;
  endAt?: Date | null;
  status: PlannerStatus;
  assignedTo?: mongoose.Types.ObjectId | null;
  createdBy: mongoose.Types.ObjectId;
  // Content-specific fields
  channel?: mongoose.Types.ObjectId | null;
  campaign?: mongoose.Types.ObjectId | null;
  contentFormat?: ContentFormat | null;
  assetLink?: string;
  // Meeting-specific fields
  meetingType?: MeetingType | null;
  location?: string;
  meetingLink?: string;
  attendees: string[];
  lead?: mongoose.Types.ObjectId | null;
  completedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const plannerItemSchema = new Schema<IPlannerItem>(
  {
    itemType: {
      type: String,
      enum: ['content', 'meeting'],
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 3000,
    },
    scheduledAt: {
      type: Date,
      required: true,
      index: true,
    },
    endAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['planned', 'in_progress', 'completed', 'cancelled'],
      default: 'planned',
      index: true,
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    channel: {
      type: Schema.Types.ObjectId,
      ref: 'Channel',
      default: null,
      index: true,
    },
    campaign: {
      type: Schema.Types.ObjectId,
      ref: 'Campaign',
      default: null,
    },
    contentFormat: {
      type: String,
      enum: [
        'post',
        'reel_video',
        'story',
        'carousel',
        'blog_article',
        'newsletter',
        'ad_creative',
        'broadcast',
        null,
      ],
      default: null,
    },
    assetLink: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    meetingType: {
      type: String,
      enum: ['client_demo', 'sales_pitch', 'team_sync', 'onboarding', 'partner', 'other', null],
      default: null,
    },
    location: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    meetingLink: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    attendees: {
      type: [String],
      default: [],
    },
    lead: {
      type: Schema.Types.ObjectId,
      ref: 'Lead',
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

plannerItemSchema.index({ itemType: 1, scheduledAt: 1 });
plannerItemSchema.index({ assignedTo: 1, scheduledAt: 1 });
plannerItemSchema.index({ status: 1, scheduledAt: 1 });

export const PlannerItem = mongoose.model<IPlannerItem>('PlannerItem', plannerItemSchema);
