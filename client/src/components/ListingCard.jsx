import { Link } from 'react-router-dom';
import { formatCurrency, getPrimaryImage, AUCTION_STATE_LABELS } from '../utils/formatters';

export function ListingCard({ listing, auction }) {
  return (
    <Link
      to={auction ? `/auctions/${auction._id}` : `/listings/${listing._id}`}
      className="group overflow-hidden rounded-lg border border-ink/10 bg-white transition-shadow hover:shadow-lg"
    >
      <div className="aspect-[4/3] overflow-hidden bg-ink/5">
        <img
          src={getPrimaryImage(listing)}
          alt={listing.title}
          className="h-full w-full object-cover transition-transform group-hover:scale-105"
        />
      </div>
      <div className="p-4">
        <p className="text-xs uppercase tracking-wider text-muted">{listing.category}</p>
        <h3 className="mt-1 font-serif text-lg leading-tight">{listing.title}</h3>
        {listing.era && <p className="mt-1 text-sm text-muted">{listing.era}</p>}
        {auction && (
          <div className="mt-3 flex items-center justify-between">
            <span className={`text-xs font-medium uppercase ${auction.state === 'LIVE' ? 'text-green-600' : 'text-muted'}`}>
              {AUCTION_STATE_LABELS[auction.state] || auction.state}
            </span>
            <span className="font-medium text-gold">
              {formatCurrency(auction.currentBid || auction.startPrice)}
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}
