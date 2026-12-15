export const ROLES = ['buyer', 'seller', 'expert', 'admin'];

export const LISTING_STATUSES = [
  'draft',
  'submitted',
  'expert_review',
  'seller_review',
  'negotiating',
  'withdrawn',
  'pending_approval',
  'approved',
  'rejected',
  'in_auction',
  'sold',
  'unsold',
];

export const NOTIFICATION_TYPES = [
  'outbid',
  'auction_open',
  'auction_ending',
  'auction_won',
  'auction_lost',
  'payment_due',
  'payment_received',
  'shipped',
  'delivered',
  'listing_approved',
  'listing_rejected',
  'expert_assigned',
  'valuation_submitted',
  'system',
];

export const ORDER_STATUSES = [
  'pending_payment',
  'paid',
  'fulfillment',
  'shipped',
  'delivered',
  'completed',
  'cancelled',
];
