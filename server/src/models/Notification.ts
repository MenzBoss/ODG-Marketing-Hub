import mongoose, { Document, Schema } from 'mongoose';

export type NotificationType =
  | 'lead_assigned'
  | 'deal_won'
  | 'followup_due'
  | 'followup_overdue'
  | 'planner_content'
  | 'planner_meeting'
  | 'system';

export interface INotification extends Document {
  recipient: mongoose.Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  sourceKey?: string;
  isRead: boolean;
  isDismissed: boolean;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    recipient: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        'lead_assigned',
        'deal_won',
        'followup_due',
        'followup_overdue',
        'planner_content',
        'planner_meeting',
        'system',
      ],
      default: 'system',
    },
    title: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    link: {
      type: String,
    },
    sourceKey: {
      type: String,
      sparse: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    isDismissed: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });
notificationSchema.index(
  { recipient: 1, sourceKey: 1 },
  { unique: true, partialFilterExpression: { sourceKey: { $exists: true, $type: 'string' } } }
);

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);
