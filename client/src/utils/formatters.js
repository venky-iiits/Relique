export function formatCurrency(amount, currency = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount || 0);
}

export function formatDate(date) {
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function formatDateTime(date) {
  return new Date(date).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getTimeRemaining(endTime) {
  const diff = new Date(endTime) - new Date();
  if (diff <= 0) return { hours: 0, minutes: 0, seconds: 0, total: 0 };

  const hours = Math.floor(diff / (1000 * 60 * 60));
  const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
  const seconds = Math.floor((diff % (1000 * 60)) / 1000);
  return { hours, minutes, seconds, total: diff };
}

const demoArt = {
  ceramics: '/demo/vase.svg',
  painting: '/demo/landscape.svg',
  furniture: '/demo/desk.svg',
  jewelry: '/demo/brooch.svg',
  sculpture: '/demo/bust.svg',
};

export function replaceFailedImage(event) {
  const image = event.currentTarget;
  if (image.getAttribute('src') !== '/no-photo.svg') image.src = '/no-photo.svg';
}

export function getPrimaryImage(listing) {
  const primary = listing?.images?.find((img) => img.isPrimary);
  const url = primary?.url || listing?.images?.[0]?.url;
  if (url?.startsWith('https://placehold.co/')) return demoArt[listing.category] || '/no-photo.svg';
  return url || '/no-photo.svg';
}

export const CATEGORIES = [
  { value: 'painting', label: 'Painting' },
  { value: 'sculpture', label: 'Sculpture' },
  { value: 'furniture', label: 'Furniture' },
  { value: 'ceramics', label: 'Ceramics' },
  { value: 'jewelry', label: 'Jewelry' },
  { value: 'manuscript', label: 'Manuscript' },
  { value: 'other', label: 'Other' },
];

export const AUCTION_STATE_LABELS = {
  DRAFT: 'Draft',
  SCHEDULED: 'Scheduled',
  LIVE: 'Live',
  EXTENDED: 'Extended',
  ENDED: 'Ended',
  SOLD: 'Sold',
  UNSOLD: 'Unsold',
  PAYMENT_PENDING: 'Payment Pending',
  PAID: 'Paid',
  FULFILLMENT: 'Fulfillment',
  COMPLETED: 'Completed',
};

export function auctionPriceLabel(auction) {
  if (['SOLD', 'PAYMENT_PENDING', 'PAID', 'FULFILLMENT', 'COMPLETED'].includes(auction.state)) return 'Final price';
  if (!auction.bidCount) return 'Opening price';
  return ['LIVE', 'EXTENDED'].includes(auction.state) ? 'Current bid' : 'Highest bid';
}
