import { Link } from 'react-router-dom';
import { auctionPriceLabel, formatCurrency, getPrimaryImage, replaceFailedImage, AUCTION_STATE_LABELS } from '../utils/formatters';

export function ListingCard({ listing, auction }) {
  return (
    <Link
      to={auction ? `/auctions/${auction._id}` : `/listings/${listing._id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-ink/5 bg-white transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)]"
    >
      <div className="aspect-[4/3] w-full overflow-hidden bg-ink/5 relative">
        <img
          onError={replaceFailedImage}
          src={getPrimaryImage(listing)}
          alt={listing.title}
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
        />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-gold/80">{listing.category}</p>
        <h3 className="mt-2 font-serif text-xl leading-snug text-ink line-clamp-2">{listing.title}</h3>
        {listing.era && <p className="mt-1 text-sm text-muted">{listing.era}</p>}
        <div className="mt-auto pt-4">
          {auction ? (
            <div className="flex items-center justify-between border-t border-ink/5 pt-3">
              <span className={`text-xs font-semibold uppercase tracking-wider ${auction.state === 'LIVE' ? 'text-green-600' : 'text-muted'}`}>
                {AUCTION_STATE_LABELS[auction.state] || auction.state}
              </span>
              <span className="text-right font-serif text-lg font-medium text-ink">
                <span className="block font-sans text-xs text-muted">{auctionPriceLabel(auction)}</span>
                {formatCurrency(auction.winningBid ?? (auction.bidCount ? auction.currentBid : auction.startPrice))}
              </span>
            </div>
          ) : (
            listing.estimatedValue?.low && (
              <div className="flex items-center justify-between border-t border-ink/5 pt-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted">Est. Value</span>
                <span className="text-sm font-medium text-ink/80">
                  {formatCurrency(listing.estimatedValue.low)} - {formatCurrency(listing.estimatedValue.high)}
                </span>
              </div>
            )
          )}
        </div>
      </div>
    </Link>
  );
}
