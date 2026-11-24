import mongoose, { Document, Schema } from 'mongoose';

export type ChannelCategory =
  | 'Social Media'
  | 'Direct/Call'
  | 'Digital'
  | 'Offline'
  | 'Referral'
  | 'Event'
  | 'Other';

export interface IChannel extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  code: string;
  category: ChannelCategory;
  status: 'active' | 'inactive';
  color: string;
  icon: string;
  displayOrder: number;
  description?: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export const DEFAULT_CHANNELS: Array<{
  name: string;
  code: string;
  category: ChannelCategory;
  color: string;
  icon: string;
  displayOrder: number;
  description: string;
}> = [
  { name: 'Facebook', code: 'facebook', category: 'Social Media', color: '#1877F2', icon: 'Facebook', displayOrder: 1, description: 'Facebook Page posts, Messenger & Meta Lead Ads' },
  { name: 'Instagram', code: 'instagram', category: 'Social Media', color: '#E4405F', icon: 'Instagram', displayOrder: 2, description: 'Instagram Reels, Stories, DMs & Ads' },
  { name: 'TikTok', code: 'tiktok', category: 'Social Media', color: '#00F2FE', icon: 'Video', displayOrder: 3, description: 'TikTok short videos & paid promotions' },
  { name: 'WhatsApp', code: 'whatsapp', category: 'Direct/Call', color: '#25D366', icon: 'MessageCircle', displayOrder: 4, description: 'Direct WhatsApp Business enquiries & broadcasts' },
  { name: 'LinkedIn', code: 'linkedin', category: 'Social Media', color: '#0A66C2', icon: 'Linkedin', displayOrder: 5, description: 'B2B fleet management & corporate IT outreach' },
  { name: 'X/Twitter', code: 'twitter', category: 'Social Media', color: '#64748B', icon: 'Twitter', displayOrder: 6, description: 'X/Twitter posts, threads & DMs' },
  { name: 'YouTube', code: 'youtube', category: 'Social Media', color: '#FF0000', icon: 'Youtube', displayOrder: 7, description: 'Product demos, GPS tutorials & video ads' },
  { name: 'Google/SEO', code: 'google_seo', category: 'Digital', color: '#4285F4', icon: 'Search', displayOrder: 8, description: 'Google Search Ads, Google Business Profile & organic SEO' },
  { name: 'Website Form', code: 'website_form', category: 'Digital', color: '#FF7518', icon: 'Globe', displayOrder: 9, description: 'Website quote requests & contact forms' },
  { name: 'Phone Call (Inbound)', code: 'phone_inbound', category: 'Direct/Call', color: '#10B981', icon: 'PhoneIncoming', displayOrder: 10, description: 'Direct inbound customer phone enquiries' },
  { name: 'Cold Call (Outbound)', code: 'cold_call', category: 'Direct/Call', color: '#F59E0B', icon: 'PhoneOutgoing', displayOrder: 11, description: 'Proactive outbound telesales calls' },
  { name: 'Walk-in', code: 'walk_in', category: 'Offline', color: '#8B5CF6', icon: 'Store', displayOrder: 12, description: 'Customers visiting ODG office/showroom directly' },
  { name: 'Referral', code: 'referral', category: 'Referral', color: '#EC4899', icon: 'Users', displayOrder: 13, description: 'Word-of-mouth & existing client referrals' },
  { name: 'Flyers/Billboards', code: 'flyers_billboards', category: 'Offline', color: '#F97316', icon: 'FileText', displayOrder: 14, description: 'Printed flyers, banners, posters & roadside billboards' },
  { name: 'Radio/TV', code: 'radio_tv', category: 'Offline', color: '#6366F1', icon: 'Radio', displayOrder: 15, description: 'Radio spots, jingles & TV interviews/commercials' },
  { name: 'Events/Exhibitions', code: 'events', category: 'Event', color: '#A855F7', icon: 'Calendar', displayOrder: 16, description: 'Trade shows, auto expos & corporate tech summits' },
  { name: 'Other', code: 'other', category: 'Other', color: '#94A3B8', icon: 'MoreHorizontal', displayOrder: 17, description: 'Miscellaneous or uncategorized lead avenues' },
];

const channelSchema = new Schema<IChannel>(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ['Social Media', 'Direct/Call', 'Digital', 'Offline', 'Referral', 'Event', 'Other'],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      index: true,
    },
    color: {
      type: String,
      default: '#FF7518',
    },
    icon: {
      type: String,
      default: 'Compass',
    },
    displayOrder: {
      type: Number,
      default: 99,
    },
    description: {
      type: String,
      trim: true,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

channelSchema.index({ status: 1, displayOrder: 1 });

export const Channel = mongoose.model<IChannel>('Channel', channelSchema);
