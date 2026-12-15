import { useEffect, useState } from 'react';
import { auctionApi, listingApi } from '../api/client';
import { ListingCard } from '../components/ListingCard';
import { Link } from 'react-router-dom';

export function HomePage() {
  const [status, setStatus] = useState('loading');
  const [liveAuctions, setLiveAuctions] = useState([]);
  const [upcoming, setUpcoming] = useState([]);
  const [listings, setListings] = useState([]);

  useEffect(() => {
    Promise.all([
      auctionApi.getAll({ state: 'live', limit: 4 }),
      auctionApi.getAll({ state: 'upcoming', limit: 4 }),
      listingApi.getAll({ limit: 4 }),
    ]).then(([live, up, list]) => {
      setLiveAuctions(live.auctions || []);
      setUpcoming(up.auctions || []);
      setListings(list.listings || []);
      setStatus('ready');
    }).catch(() => setStatus('failed'));
  }, []);

  return (
    <div>
      {/* Hero Section */}
      <section className="relative flex min-h-[85vh] items-center justify-center overflow-hidden bg-ink">
        <div className="absolute inset-0 bg-gradient-to-br from-ink via-ink to-[#1a1a24] opacity-90"></div>
        {/* Abstract decorative elements for a museum vibe */}
        <div className="absolute -top-[20%] -right-[10%] h-[70vw] w-[70vw] rounded-full bg-gold/5 blur-[120px]"></div>
        <div className="absolute -bottom-[20%] -left-[10%] h-[50vw] w-[50vw] rounded-full bg-white/5 blur-[100px]"></div>
        
        <div className="relative mx-auto max-w-7xl px-4 py-20 text-center z-10">
          <span className="inline-block rounded-full border border-gold/30 bg-gold/10 px-4 py-1.5 text-xs font-medium uppercase tracking-[0.3em] text-gold mb-6">
            Fine Art & Antiquities
          </span>
          <h1 className="mx-auto max-w-5xl font-serif text-5xl leading-tight tracking-tight text-white md:text-7xl lg:text-8xl">
            Curated Masterpieces for the <span className="text-gold italic">Modern Collector</span>
          </h1>
          <p className="mx-auto mt-8 max-w-2xl text-lg font-light text-cream/70 md:text-xl">
            Discover and bid on authenticated masterpieces and rare antiquities. Experience real-time auctions backed by verified provenance.
          </p>
          <div className="mt-12 flex flex-col items-center justify-center gap-5 sm:flex-row">
            <Link to={liveAuctions.length || status !== 'ready' ? '/auctions' : upcoming.length ? '/auctions?state=upcoming' : '/auctions?state=ended'} className="w-full sm:w-auto rounded-full bg-gold px-8 py-4 text-sm font-medium tracking-wide text-ink transition-all hover:bg-white hover:shadow-[0_0_40px_rgba(212,175,55,0.3)]">
              {status !== 'ready' ? 'View Auctions' : liveAuctions.length ? 'View Live Auctions' : upcoming.length ? 'View Upcoming Auctions' : 'View Past Auctions'}
            </Link>
            <Link to="/browse" className="w-full sm:w-auto rounded-full border border-cream/20 bg-white/5 px-8 py-4 text-sm font-medium tracking-wide text-cream backdrop-blur-md transition-all hover:bg-white/10 hover:border-cream/40">
              Browse Collection
            </Link>
          </div>
        </div>
      </section>

      {status !== 'ready' ? (
        <p role="status" className="p-12 text-center">{status === 'failed' ? 'Could not load the collection. Please refresh to try again.' : 'Loading collection…'}</p>
      ) : <>
      {/* Live Auctions */}
      {liveAuctions.length > 0 && (
        <section className="bg-[#FAFAFA] px-4 py-24">
          <div className="mx-auto max-w-7xl">
            <div className="mb-12 flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
              <div>
                <div className="flex items-center gap-3">
                  <span className="relative flex h-3 w-3">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75"></span>
                    <span className="relative inline-flex h-3 w-3 rounded-full bg-red-500"></span>
                  </span>
                  <p className="text-sm font-bold uppercase tracking-widest text-red-500">Live Now</p>
                </div>
                <h2 className="mt-3 font-serif text-4xl text-ink md:text-5xl">Active Auctions</h2>
              </div>
              <Link to="/auctions" className="group flex items-center gap-2 text-sm font-medium text-gold hover:text-gold/80 transition-colors">
                View all live lots
                <span className="transition-transform group-hover:translate-x-1">→</span>
              </Link>
            </div>
            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {liveAuctions.map((a) => (
                <ListingCard key={a._id} listing={a.listingId} auction={a} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Recent / Featured */}
      <section className="bg-white px-4 py-24 border-t border-ink/5">
        <div className="mx-auto max-w-7xl">
          <div className="mb-12 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold">Curated Selection</p>
            <h2 className="mt-3 font-serif text-4xl text-ink md:text-5xl">Recent Additions</h2>
            <div className="mx-auto mt-6 h-px w-24 bg-gold/30"></div>
          </div>
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {listings.map((l) => (
              <ListingCard key={l._id} listing={l} />
            ))}
          </div>
          <div className="mt-12 text-center">
            <Link to="/browse" className="inline-block rounded-full border border-ink/20 bg-white px-8 py-3 text-sm font-medium text-ink transition-all hover:bg-ink/5">
              Explore the full collection
            </Link>
          </div>
        </div>
      </section>

      {/* Upcoming Auctions */}
      <section className="bg-[#FAFAFA] px-4 py-24 border-t border-ink/5">
        <div className="mx-auto max-w-7xl">
          <div className="mb-12 flex flex-col items-start justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted">Preview</p>
              <h2 className="mt-3 font-serif text-4xl text-ink md:text-5xl">Upcoming Lots</h2>
            </div>
          </div>
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {upcoming.map((a) => (
              <ListingCard key={a._id} listing={a.listingId} auction={a} />
            ))}
            {!upcoming.length && (
              <div className="col-span-full rounded-2xl border border-dashed border-ink/20 bg-white/50 py-20 text-center">
                <p className="font-serif text-2xl text-ink/60">No upcoming auctions scheduled.</p>
              </div>
            )}
          </div>
        </div>
      </section>
      </>}
    </div>
  );
}
