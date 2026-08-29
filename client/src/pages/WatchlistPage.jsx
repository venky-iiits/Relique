import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { watchlistApi } from '../api/client';
import { ListingCard } from '../components/ListingCard';

export function WatchlistPage() {
  const [listings, setListings] = useState([]);

  useEffect(() => {
    watchlistApi.get().then((d) => setListings(d.listings || [])).catch(console.error);
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <h1 className="font-serif text-3xl">Watchlist</h1>
      <p className="mt-2 text-muted">Items you're tracking</p>
      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {listings.map((l) => (
          <ListingCard key={l._id} listing={l} />
        ))}
        {!listings.length && (
          <div className="col-span-full text-center py-12">
            <p className="text-muted">Your watchlist is empty.</p>
            <Link to="/browse" className="mt-2 inline-block text-gold hover:underline">Browse collection →</Link>
          </div>
        )}
      </div>
    </div>
  );
}
