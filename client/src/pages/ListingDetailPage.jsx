import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { listingApi, auctionApi, watchlistApi, provenanceApi, valuationApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatCurrency, getPrimaryImage, AUCTION_STATE_LABELS } from '../utils/formatters';
import { ProvenanceTimeline } from '../components/ProvenanceTimeline';

export function ListingDetailPage() {
  const { id } = useParams();
  const { isAuthenticated, hasRole } = useAuth();
  const [listing, setListing] = useState(null);
  const [auction, setAuction] = useState(null);
  const [provenance, setProvenance] = useState({ events: [] });
  const [valuation, setValuation] = useState(null);
  const [watching, setWatching] = useState(false);

  useEffect(() => {
    listingApi.getOne(id).then((d) => setListing(d.listing)).catch(console.error);
    provenanceApi.get(id).then((d) => setProvenance(d.record || { events: [] })).catch(() => {});
    valuationApi.getByListing(id).then((d) => setValuation(d.valuation)).catch(() => {});
    auctionApi.getAll({ limit: 100 }).then((d) => {
      const a = d.auctions?.find((au) => au.listingId?._id === id || au.listingId === id);
      setAuction(a || null);
    }).catch(() => {});
    if (isAuthenticated) {
      watchlistApi.check(id).then((d) => setWatching(d.isWatching)).catch(() => {});
    }
  }, [id, isAuthenticated]);

  const toggleWatchlist = async () => {
    if (watching) {
      await watchlistApi.remove({ listingId: id });
      setWatching(false);
    } else {
      await watchlistApi.add({ listingId: id });
      setWatching(true);
    }
  };

  if (!listing) return <div className="py-20 text-center">Loading...</div>;

  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <div className="grid gap-12 lg:grid-cols-2">
        <div>
          <div className="aspect-square overflow-hidden rounded-lg bg-ink/5">
            <img src={getPrimaryImage(listing)} alt={listing.title} className="h-full w-full object-cover" />
          </div>
          {listing.images?.length > 1 && (
            <div className="mt-4 grid grid-cols-4 gap-2">
              {listing.images.map((img) => (
                <img key={img._id || img.url} src={img.url} alt="" className="aspect-square rounded object-cover" />
              ))}
            </div>
          )}
        </div>

        <div>
          <p className="text-xs uppercase tracking-widest text-gold">{listing.category}</p>
          <h1 className="mt-2 font-serif text-4xl">{listing.title}</h1>
          {listing.era && <p className="mt-2 text-muted">{listing.era} · {listing.origin}</p>}

          <div className="mt-6 rounded-lg border border-ink/10 p-4">
            <p className="text-sm text-muted">Condition: <span className="capitalize text-ink">{listing.condition}</span></p>
            {listing.estimatedValue?.low && (
              <p className="mt-2 text-sm">Expert Estimate: {formatCurrency(listing.estimatedValue.low)} – {formatCurrency(listing.estimatedValue.high)}</p>
            )}
          </div>

          {auction && (
            <div className="mt-6 rounded-lg border border-gold/30 bg-gold/5 p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm uppercase tracking-wider">{AUCTION_STATE_LABELS[auction.state]}</span>
                <span className="font-serif text-2xl text-gold">{formatCurrency(auction.currentBid || auction.startPrice)}</span>
              </div>
              <Link to={`/auctions/${auction._id}`} className="mt-4 block rounded bg-ink py-3 text-center text-white hover:bg-ink/90">
                {['LIVE', 'EXTENDED'].includes(auction.state) ? 'Enter Live Auction' : 'View Auction'}
              </Link>
            </div>
          )}

          {isAuthenticated && hasRole('buyer', 'admin') && (
            <button onClick={toggleWatchlist} className="mt-4 w-full rounded border border-ink/20 py-2 hover:bg-ink/5">
              {watching ? '♥ On Watchlist' : '♡ Add to Watchlist'}
            </button>
          )}

          <div className="mt-8">
            <h2 className="font-serif text-xl">Description</h2>
            <p className="mt-2 text-muted leading-relaxed">{listing.description}</p>
          </div>
        </div>
      </div>

      {valuation && (
        <section className="mt-16">
          <h2 className="font-serif text-2xl">Expert Valuation</h2>
          <div className="mt-4 rounded-lg border border-ink/10 bg-white p-6">
            <p className="text-sm text-muted">By {valuation.expertId?.profile?.firstName} {valuation.expertId?.profile?.lastName}</p>
            <p className="mt-2">Estimate: {formatCurrency(valuation.estimatedLow)} – {formatCurrency(valuation.estimatedHigh)}</p>
            <p className="mt-2 capitalize">Authenticity: {valuation.authenticityOpinion?.replace(/_/g, ' ')}</p>
            <p className="mt-4">{valuation.conditionReport}</p>
          </div>
        </section>
      )}

      <section className="mt-16">
        <h2 className="font-serif text-2xl">Provenance</h2>
        <div className="mt-6">
          <ProvenanceTimeline events={provenance.events} />
        </div>
      </section>
    </div>
  );
}
