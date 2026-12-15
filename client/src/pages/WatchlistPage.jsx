import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { watchlistApi } from '../api/client';
import { ListingCard } from '../components/ListingCard';
import { WatchButton } from '../components/WatchButton';
import { formatDateTime } from '../utils/formatters';

export function WatchlistPage() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let sequence = 0;
    async function refresh() {
      const current = ++sequence;
      try {
        const data = await watchlistApi.get();
        if (!active || current !== sequence) return;
        const auctions = new Map(data.auctions.map(a => [a.listingId, a]));
        const rows = data.listings.map(listing => ({ listing, auction: auctions.get(listing._id) }));
        const priority = ({ auction }) => {
          if (['LIVE', 'EXTENDED'].includes(auction?.state)) return Date.parse(auction.endTime);
          if (auction?.state === 'SCHEDULED') return 1e14 + Date.parse(auction.startTime);
          return 2e14;
        };
        setItems(rows.sort((a, b) => priority(a) - priority(b)));
        setError('');
      } catch (err) {
        if (active) setError(err.message);
      }
    }
    refresh();
    const timer = setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <h1 className="font-serif text-3xl">Watchlist</h1>
      <p className="mt-2 text-muted">Live lots appear first, ordered by closing time. You’ll receive alerts when bidding opens and when it’s ending soon.</p>
      {error && <p role="alert">{error}</p>}
      {!items && !error && <p className="mt-6">Loading saved items…</p>}
      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {items?.map(({ listing, auction }) => (
          <article key={listing._id}>
            <ListingCard listing={listing} auction={auction} />
            {auction && <p className="mt-3 text-sm text-muted">
              {auction.state === 'SCHEDULED' ? 'Opens ' + formatDateTime(auction.startTime)
                : (['LIVE','EXTENDED'].includes(auction.state) ? 'Closes ' : 'Closed ') + formatDateTime(auction.endTime)}
            </p>}
            <WatchButton listingId={listing._id} onRemove={id => setItems(rows => rows.filter(r => r.listing._id !== id))} />
          </article>
        ))}
        {items?.length === 0 && <div className="col-span-full py-12 text-center">
          <p>Your watchlist is empty.</p>
          <Link to="/browse" className="mt-2 inline-block text-gold underline">Browse collection</Link>
        </div>}
      </div>
    </div>
  );
}
