export const AUCTION_STATES = [
  'DRAFT',
  'SCHEDULED',
  'LIVE',
  'EXTENDED',
  'ENDED',
  'SOLD',
  'UNSOLD',
  'PAYMENT_PENDING',
  'PAID',
  'FULFILLMENT',
  'COMPLETED',
];

export const VALID_TRANSITIONS = {
  DRAFT: ['SCHEDULED'],
  SCHEDULED: ['LIVE', 'UNSOLD'],
  LIVE: ['EXTENDED', 'PAYMENT_PENDING', 'UNSOLD'],
  EXTENDED: ['PAYMENT_PENDING', 'UNSOLD'],
  ENDED: ['SOLD', 'UNSOLD'],
  SOLD: ['PAYMENT_PENDING'],
  UNSOLD: [],
  PAYMENT_PENDING: ['COMPLETED'],
  PAID: ['FULFILLMENT'],
  FULFILLMENT: ['COMPLETED'],
  COMPLETED: [],
};

export const BIDDABLE_STATES = ['LIVE', 'EXTENDED'];

export function canTransition(from, to) {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}
