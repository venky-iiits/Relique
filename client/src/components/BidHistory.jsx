import { formatCurrency, formatDateTime } from '../utils/formatters';

export function BidHistory({ bids, live }) {
  if (!bids?.length) {
    return <p className="text-sm text-muted">{live ? 'No bids yet.' : 'No bids recorded.'}</p>;
  }

  return (
    <div className="divide-y divide-ink/10">
      {bids.map((bid) => (
        <div key={bid._id} className="flex items-center justify-between py-3">
          <div>
            <p className="text-sm font-medium">
              {bid.automatic && <span className="mr-2 text-xs text-muted">Auto</span>}
              {bid.bidderId?.profile?.firstName || 'Bidder'} {bid.bidderId?.profile?.lastName || ''}
            </p>
            <p className="text-xs text-muted">{formatDateTime(bid.placedAt)}</p>
          </div>
          <div className="text-right">
            <p className="font-medium text-gold">{formatCurrency(bid.amount)}</p>
            {live && bid.isWinning && <span className="text-xs text-green-600">Leading</span>}
          </div>
        </div>
      ))}
    </div>
  );
}
