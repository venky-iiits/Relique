import { WatchButton } from '../components/WatchButton';
import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { listingApi, auctionApi, provenanceApi, valuationApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { auctionPriceLabel, formatCurrency, getPrimaryImage, replaceFailedImage, AUCTION_STATE_LABELS } from '../utils/formatters';
import { ProvenanceTimeline } from '../components/ProvenanceTimeline';

export function ListingDetailPage() {
  const { id } = useParams();
  const { isAuthenticated, hasRole } = useAuth();
  const [listing, setListing] = useState(null);
  const [auction, setAuction] = useState(null);
  const [provenance, setProvenance] = useState({ events: [] });
  const [valuation, setValuation] = useState(null);
  const [loading, setLoading] = useState(true);

  const [photo, setPhoto] = useState(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setPhoto(null);
    Promise.all([
      listingApi.getOne(id),
      provenanceApi.get(id).catch(() => null),
      valuationApi.getByListing(id).catch(() => null),
      auctionApi.getAll({ listingId: id }).catch(() => null),
    ]).then(([item, history, estimate, rooms]) => {
      if (!active) return;
      setListing(item.listing);
      setProvenance(history?.record || { events: [] });
      setValuation(estimate?.valuation);
      setAuction(rooms?.auctions?.[0] || null);
    }).catch(() => { if (active) setListing(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, isAuthenticated]);

  if (!loading && !listing) return (
    <div role="alert" className="p-12 text-center">
      <h1 className="mb-4 font-serif text-3xl">Listing unavailable</h1>
      <Link className="underline" to="/browse">Browse collection</Link>
    </div>
  );

  if (loading || !listing) return (
    <div className="flex h-[50vh] items-center justify-center">
      <div className="flex flex-col items-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-gold border-t-transparent"></div>
        <p className="mt-4 font-serif text-lg text-ink">Retrieving archives...</p>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <div className="mb-8 flex items-center gap-2 text-sm text-ink/50 font-medium uppercase tracking-wider">
        <Link to="/browse" className="hover:text-gold transition-colors">Collection</Link>
        <span>/</span>
        <span className="text-gold">{listing.category}</span>
      </div>

      <div className="flex flex-col lg:flex-row gap-12 items-start">
        {/* Left Column: Image Gallery (Editorial Style) */}
        <div className="w-full lg:w-[60%] flex flex-col gap-6">
          <div className="overflow-hidden rounded-3xl bg-ink/5 border border-ink/5 shadow-sm">
            <img onError={replaceFailedImage} src={photo || getPrimaryImage(listing)} alt={listing.title} className="w-full h-auto object-cover max-h-[75vh]" />
          </div>
          {listing.images?.length > 1 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {listing.images.map((img, index) => (
                <button type="button" key={img._id || img.url} onClick={() => setPhoto(img.url)}
                  aria-label={`Show photo ${index + 1}`} aria-pressed={(photo || getPrimaryImage(listing)) === img.url} className="aspect-square overflow-hidden rounded-2xl bg-ink/5 border border-ink/5 hover:opacity-90 transition-opacity cursor-pointer">
                  <img onError={replaceFailedImage} src={img.url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}

          {/* Description Section */}
          <div className="mt-8 rounded-3xl bg-white p-10 border border-ink/5 shadow-[0_8px_30px_rgb(0,0,0,0.02)]">
            <h2 className="font-serif text-3xl text-ink">The Story</h2>
            <div className="mt-6 h-px w-16 bg-gold/50"></div>
            <p className="mt-6 text-ink/70 leading-loose text-lg font-light whitespace-pre-wrap">{listing.description}</p>
          </div>
        </div>

        {/* Right Column: Sticky Details & Actions */}
        <div className="w-full lg:w-[40%] lg:sticky lg:top-28 space-y-8">
          {/* Header Info */}
          <div>
            <h1 className="font-serif text-4xl md:text-5xl leading-tight text-ink">{listing.title}</h1>
            {(listing.era || listing.origin) && (
              <p className="mt-4 text-lg font-light text-ink/60">
                {listing.era && <span>{listing.era}</span>}
                {listing.era && listing.origin && <span> · </span>}
                {listing.origin && <span>{listing.origin}</span>}
              </p>
            )}
          </div>

          {/* Action Box */}
          <div className="rounded-3xl bg-white/60 backdrop-blur-xl p-8 border border-ink/10 shadow-[0_8px_40px_rgb(0,0,0,0.06)]">
            <div className="flex items-center justify-between pb-6 border-b border-ink/10">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-ink/50">Condition</p>
                <p className="mt-1 font-medium capitalize text-ink text-lg">{listing.condition}</p>
              </div>
              {listing.estimatedValue?.low && (
                <div className="text-right">
                  <p className="text-xs font-semibold uppercase tracking-widest text-ink/50">Expert Estimate</p>
                  <p className="mt-1 font-medium text-ink text-lg">
                    {formatCurrency(listing.estimatedValue.low)} <span className="text-ink/40">–</span> {formatCurrency(listing.estimatedValue.high)}
                  </p>
                </div>
              )}
            </div>

            {auction ? (
              <div className="pt-6">
                <div className="flex flex-col items-center justify-center rounded-2xl bg-ink/5 py-6 px-4 mb-6">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-widest ${['LIVE', 'EXTENDED'].includes(auction.state) ? 'bg-red-500/10 text-red-600' : 'bg-ink/10 text-ink/60'}`}>
                    {['LIVE', 'EXTENDED'].includes(auction.state) && <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse"></span>}
                    {AUCTION_STATE_LABELS[auction.state]}
                  </span>
                  <p className="mt-4 text-sm font-medium text-ink/60">{auctionPriceLabel(auction)}</p>
                  <p className="font-serif text-3xl sm:text-5xl text-gold mt-1 break-all">{formatCurrency(auction.winningBid ?? (auction.bidCount ? auction.currentBid : auction.startPrice))}</p>
                </div>
                
                <Link to={`/auctions/${auction._id}`} className="block w-full rounded-full bg-ink py-4 text-center text-sm font-semibold tracking-wide text-white hover:bg-ink/90 transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5">
                  {['LIVE', 'EXTENDED'].includes(auction.state) ? 'Enter Live Room' : 'View Auction Room'}
                </Link>
              </div>
            ) : (
              <div className="pt-6">
                 <div className="rounded-2xl border border-dashed border-ink/20 bg-ink/5 py-8 text-center px-4">
                  <p className="font-serif text-xl text-ink/70">Not yet in auction</p>
                  <p className="mt-2 text-sm text-ink/50">This item is currently being prepared for a future sale.</p>
                </div>
              </div>
            )}

            {isAuthenticated && hasRole('buyer', 'seller', 'admin') && (
              <WatchButton key={id} listingId={id} />
            )}
          </div>

          {/* Expert Valuation Summary */}
          {valuation && (
            <div className="rounded-3xl bg-ink text-white p-8 shadow-xl">
              <div className="flex items-center gap-3 mb-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-gold text-lg">🛡️</span>
                <div>
                  <h3 className="font-serif text-xl">Expert Valuation</h3>
                  <p className="text-xs text-white/50 uppercase tracking-wider">Verified Authenticity</p>
                </div>
              </div>
              <div className="space-y-4">
                <div className="flex justify-between border-b border-white/10 pb-4">
                  <span className="text-white/60">Appraiser</span>
                  <span className="font-medium">{valuation.expertId?.profile?.firstName} {valuation.expertId?.profile?.lastName}</span>
                </div>
                <div className="flex justify-between border-b border-white/10 pb-4">
                  <span className="text-white/60">Opinion</span>
                  <span className="font-medium capitalize text-gold">{valuation.authenticityOpinion?.replace(/_/g, ' ')}</span>
                </div>
                <div>
                  <span className="block text-white/60 mb-2">Condition Report</span>
                  <p className="text-sm leading-relaxed text-white/90 font-light">{valuation.conditionReport}</p>
                </div>
              </div>
            </div>
          )}

          {/* Provenance */}
          <div className="rounded-3xl bg-white p-8 border border-ink/5 shadow-[0_8px_30px_rgb(0,0,0,0.02)]">
            <h3 className="font-serif text-2xl text-ink mb-6">Provenance</h3>
            {provenance.events.length > 0 ? (
              <ProvenanceTimeline events={provenance.events} />
            ) : (
              <p className="text-sm text-ink/50 italic">No provenance history recorded yet.</p>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
