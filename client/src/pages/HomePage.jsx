import { useEffect, useState } from 'react';
import { auctionApi } from '../api/client';
import { ListingCard } from '../components/ListingCard';
import { Link } from 'react-router-dom';

export function HomePage() {
  const [liveAuctions, setLiveAuctions] = useState([]);
  const [upcoming, setUpcoming] = useState([]);
  const [listings, setListings] = useState([]);

  useEffect(() => {
    Promise.all([
      auctionApi.getAll({ state: 'live', limit: 4 }),
      auctionApi.getAll({ state: 'upcoming', limit: 4 }),
      import('../api/client').then(({ listingApi }) => listingApi.getAll({ limit: 4 })),
    ]).then(([live, up, list]) => {
      setLiveAuctions(live.auctions || []);
      setUpcoming(up.auctions || []);
      setListings(list.listings || []);
    }).catch(console.error);
  }, []);

  return (
    <div>
      <section className="bg-ink px-4 py-20 text-cream">
        <div className="mx-auto max-w-7xl text-center">
          <p className="text-sm uppercase tracking-[0.3em] text-gold">Est. 2026</p>
          <h1 className="mt-4 font-serif text-5xl md:text-6xl">Art & Antiques Auction House</h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-cream/70">
            Discover authenticated masterpieces and rare antiquities. Bid live in real-time with verified provenance and expert valuations.
          </p>
          <div className="mt-8 flex justify-center gap-4">
            <Link to="/auctions" className="rounded bg-gold px-6 py-3 text-ink hover:bg-gold-dark">Live Auctions</Link>
            <Link to="/browse" className="rounded border border-cream/30 px-6 py-3 hover:bg-cream/10">Browse Collection</Link>
          </div>
        </div>
      </section>

      {liveAuctions.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-16">
          <div className="mb-8 flex items-end justify-between">
            <div>
              <p className="text-xs uppercase tracking-widest text-gold">Now Live</p>
              <h2 className="font-serif text-3xl">Active Auctions</h2>
            </div>
            <Link to="/auctions" className="text-sm text-gold hover:underline">View all →</Link>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {liveAuctions.map((a) => (
              <ListingCard key={a._id} listing={a.listingId} auction={a} />
            ))}
          </div>
        </section>
      )}

      <section className="bg-white px-4 py-16">
        <div className="mx-auto max-w-7xl">
          <div className="mb-8 flex items-end justify-between">
            <div>
              <p className="text-xs uppercase tracking-widest text-gold">Coming Soon</p>
              <h2 className="font-serif text-3xl">Upcoming Auctions</h2>
            </div>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {upcoming.map((a) => (
              <ListingCard key={a._id} listing={a.listingId} auction={a} />
            ))}
            {!upcoming.length && <p className="text-muted col-span-full">No upcoming auctions scheduled.</p>}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-16">
        <div className="mb-8">
          <p className="text-xs uppercase tracking-widest text-gold">Featured</p>
          <h2 className="font-serif text-3xl">Recent Listings</h2>
        </div>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {listings.map((l) => (
            <ListingCard key={l._id} listing={l} />
          ))}
        </div>
      </section>
    </div>
  );
}
