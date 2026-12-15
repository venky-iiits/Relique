import { WatchButton } from '../components/WatchButton';
import { PrivateLimit } from '../components/PrivateLimit';
import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { auctionApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { CountdownTimer } from '../components/CountdownTimer';
import { BidHistory } from '../components/BidHistory';
import { auctionPriceLabel, formatCurrency, getPrimaryImage, replaceFailedImage, AUCTION_STATE_LABELS } from '../utils/formatters';

export function AuctionRoomPage() {
  const { id } = useParams();
  return <AuctionRoom key={id} id={id} />;
}

function AuctionRoom({ id }) {
  const [unavailable, setUnavailable] = useState(false);
  const { user, isAuthenticated, hasRole } = useAuth();
  const { joinAuction, placeBid, connected } = useSocket();
  const [auction, setAuction] = useState(null);
  const [bidHistory, setBidHistory] = useState([]);
  const [minNextBid, setMinNextBid] = useState(0);
  const [proxy, setProxy] = useState(false);
  const [bidAmount, setBidAmount] = useState('');
  const [serverNow, setServerNow] = useState(null);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [bidPulse, setBidPulse] = useState(false);

  const latest = useRef(null);
  const submitting = useRef(false);
  const [pending, setPending] = useState(false);
  const [receipt, setReceipt] = useState('');

  const applySnapshot = useCallback(data => {
    const next = data.auction;
    if (next?._id !== id || !Array.isArray(data.bidHistory)) return;
    const prev = latest.current;
    const phase = state => ({ SCHEDULED: 0, LIVE: 1, EXTENDED: 2, UNSOLD: 3, PAYMENT_PENDING: 3, COMPLETED: 4 }[state] ?? 3);
    if (prev?._id === id && (next.version < prev.version ||
        (next.version === prev.version && phase(next.state) < phase(prev.state)))) return;
    latest.current = next;
    setAuction(next);
    setBidHistory(data.bidHistory);
    setMinNextBid(data.minNextBid);
    setServerNow(data.serverNow);
    if (prev?._id !== id || prev.version !== next.version) {
      // A changed price requires a fresh selection before submission.
      setBidAmount(prev?._id === id ? '' : String(data.minNextBid));
    }
  }, [id]);

  const loadAuction = useCallback(async () => {
    applySnapshot(await auctionApi.getOne(id));
  }, [id, applySnapshot]);

  useEffect(() => {
    setResult(null);
    setProxy(false);
    setError('');
    setReceipt('');
    loadAuction().catch(() => setUnavailable(true));
  }, [loadAuction]);

  useEffect(() => {
    if (unavailable && !auction) return;
    if (!connected) {
      if (auction && !['LIVE', 'EXTENDED', 'SCHEDULED'].includes(auction.state)) return;
      const timer = setInterval(() => loadAuction().catch(console.error), 5000);
      return () => clearInterval(timer);
    }
    return joinAuction(id, {
      'auction:state': applySnapshot,
      'bid:placed': data => {
        applySnapshot(data);
        setBidPulse(true);
        setTimeout(() => setBidPulse(false), 500);
      },
      'auction:countdown': data => {
        if (data.auctionId !== id) return;
        setServerNow(data.serverNow);
        if (data.version > latest.current?.version || latest.current?.state === 'SCHEDULED') loadAuction().catch(console.error);
      },
      'auction:ended': data => {
        setResult(data);
        loadAuction().catch(console.error);
      },
    });
  }, [id, joinAuction, loadAuction, connected, applySnapshot, auction?.state, unavailable]);

  useEffect(() => {
    if (!auction || !['SCHEDULED', 'LIVE', 'EXTENDED'].includes(auction.state)) return;
    const target = auction.state === 'SCHEDULED' ? auction.startTime : auction.endTime;
    const delay = new Date(target) - new Date(serverNow || Date.now());
    const timer = setTimeout(() => loadAuction().catch(console.error), Math.min(2147483647, Math.max(1200, delay + 1200)));
    return () => clearTimeout(timer);
  }, [auction, serverNow, loadAuction]);

  const handleBid = async e => {
    e.preventDefault();
    if (submitting.current) return;
    const amount = Number(bidAmount);
    if (!Number.isFinite(amount) || amount < minNextBid) {
      setError(`Minimum bid is ${formatCurrency(minNextBid)}`);
      return;
    }
    submitting.current = true;
    setPending(true);
    setError('');
    setReceipt('');
    try {
      const requestId = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
      const response = await placeBid(id, amount, requestId, proxy);
      applySnapshot(response);
      const winner = response.bid.bidderId?._id || response.bid.bidderId;
      setReceipt(winner !== user._id ? 'An earlier automatic bid matched or exceeded your offer.'
        : proxy ? 'Automatic bidding activated.' : `Bid of ${formatCurrency(response.bid.amount)} accepted.`);
    } catch (err) {
      setError(err.message);
      await loadAuction().catch(console.error);
    } finally {
      submitting.current = false;
      setPending(false);
    }
  };

  const quickBid = (increment) => {
    setBidAmount(String(Math.round((minNextBid + increment) * 100) / 100));
  };

  if (!auction && unavailable) return (
    <div role="alert" className="p-12 text-center">
      <h1 className="mb-4 font-serif text-3xl">Auction unavailable</h1>
      <Link className="underline" to="/auctions">Browse auctions</Link>
    </div>
  );
  if (!auction) return (
    <div className="flex h-[80vh] items-center justify-center">
      <div className="flex flex-col items-center">
        <div className="h-12 w-12 animate-spin rounded-full border-2 border-gold border-t-transparent"></div>
        <p className="mt-4 font-serif text-xl text-ink">Loading auction…</p>
      </div>
    </div>
  );

  const listing = auction.listingId;
  const isLive = ['LIVE', 'EXTENDED'].includes(auction.state);
  const upcoming = auction.state === 'SCHEDULED';
  const ended = result || (['UNSOLD', 'PAYMENT_PENDING', 'COMPLETED', 'PAID', 'SOLD', 'FULFILLMENT'].includes(auction.state) && {
    sold: auction.state !== 'UNSOLD', winnerId: auction.winnerId?._id || auction.winnerId,
    finalPrice: auction.winningBid ?? auction.currentBid,
  });
  const leading = Boolean(user && (auction.currentBidderId?._id || auction.currentBidderId) === user._id);
  const canBid = !leading && isAuthenticated && hasRole('buyer', 'seller') && user?._id !== (auction?.sellerId?._id || auction?.sellerId) && isLive && !ended;

  return (
    <div className="bg-[#fcfbf9] min-h-[90vh]">
      <div className="mx-auto max-w-7xl px-4 py-8">
        
        {/* Breadcrumb */}
        <div className="mb-6 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-ink/40">
          <Link to="/auctions" className="hover:text-gold transition-colors">Auctions</Link>
          <span>/</span>
          <Link to={`/listings/${listing?._id}`} className="hover:text-gold transition-colors">Lot #{listing?._id?.slice(-4)}</Link>
          <span>/</span>
          <span className="text-gold">{ended ? 'Results' : upcoming ? 'Upcoming' : 'Live room'}</span>
        </div>

        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          
          {/* Left Column: Image & Info */}
          <div className="lg:col-span-7 flex flex-col gap-8">
            <div className="relative overflow-hidden rounded-3xl bg-ink/5 border border-ink/10 shadow-[0_20px_50px_rgb(0,0,0,0.05)]">
              <img onError={replaceFailedImage} src={getPrimaryImage(listing)} alt={listing?.title} className="w-full object-cover max-h-[65vh]" />
              <div className="absolute top-4 left-4">
                <span className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-bold uppercase tracking-widest backdrop-blur-md shadow-lg ${isLive ? 'bg-white/90 text-red-600' : 'bg-ink/80 text-white'}`}>
                  {isLive && <span className="h-2 w-2 rounded-full bg-red-600 animate-pulse"></span>}
                  {AUCTION_STATE_LABELS[auction.state]}
                </span>
              </div>
            </div>

            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-gold">{listing?.category}</p>
              <h1 className="mt-2 font-serif text-4xl text-ink leading-tight">{listing?.title}</h1>
              <p className="mt-3 text-lg font-light text-ink/70">
                {listing?.era} {listing?.era && listing?.origin && '·'} {listing?.origin}
              </p>
            </div>

            <div className="rounded-3xl bg-white p-8 border border-ink/5 shadow-sm">
              <h2 className="font-serif text-2xl text-ink mb-6">{isLive && !ended ? 'Live activity' : 'Bid history'}</h2>
              <BidHistory bids={bidHistory} live={isLive && !ended} />
            </div>
          </div>

          {/* Right Column: Bidding Console */}
          <div className="lg:col-span-5">
            <div className="sticky top-28 space-y-6">
              
              {/* Timer */}
              {!ended && <div className="rounded-3xl bg-white p-4 shadow-sm">
                <CountdownTimer upcoming={upcoming} endTime={upcoming ? auction.startTime : auction.endTime} serverNow={serverNow} />
              </div>}

              {(upcoming || isLive) && auction.advancedFeatures?.antiSnipingEnabled && (
                <div role="status" className="rounded-xl border border-gold/30 bg-gold/5 p-4 text-sm">
                  {auction.extensionCount > 0 && <p className="mb-1 font-semibold">
                    Extended {auction.extensionCount}× · Closes at {new Date(auction.endTime).toLocaleTimeString()}
                  </p>}
                  Each bid in the final {auction.advancedFeatures.antiSnipingExtensionMinutes} minutes resets the clock to {auction.advancedFeatures.antiSnipingExtensionMinutes} minutes.
                </div>
              )}

              {listing && hasRole('buyer', 'seller', 'admin') && <WatchButton key={listing._id} listingId={listing._id} />}
              {/* Bidding Panel */}
              <div className={`rounded-3xl p-4 sm:p-8 border shadow-xl transition-colors duration-500 ${isLive ? 'bg-white border-gold/30' : 'bg-[#f4f3f0] border-ink/5'}`}>
                
                <div className="text-center mb-8">
                  <p className="text-xs font-bold uppercase tracking-widest text-ink/40 mb-2">{auctionPriceLabel(auction)}</p>
                  <p className={`font-serif text-4xl sm:text-5xl break-all transition-all duration-300 ${bidPulse ? 'text-green-500 scale-110' : 'text-gold scale-100'}`}>
                    {formatCurrency(auction.winningBid ?? (auction.bidCount ? auction.currentBid : auction.startPrice))}
                  </p>
                  <p className="mt-4 text-sm font-medium text-ink/60 bg-ink/5 inline-block px-4 py-1.5 rounded-full">
                    {auction.bidCount} {auction.bidCount === 1 ? 'bid' : 'bids'} placed
                  </p>
                  
                  {auction.hasReserve && isLive && !ended && auction.bidCount > 0 && (
                    <div className="mt-6 flex justify-center">
                      <span className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider px-3 py-1 rounded-full ${auction.reserveMet ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                        {auction.reserveMet ? '✓ Reserve Met' : '⚠ Reserve Not Met'}
                      </span>
                    </div>
                  )}
                </div>

                {ended && (
                  <div className={`mt-8 rounded-2xl p-6 text-center border ${ended.sold ? 'bg-green-50 border-green-200 text-green-800' : 'bg-ink/5 border-ink/10 text-ink/60'}`}>
                    {ended.sold ? (
                      <>
                        <h3 className="font-serif text-3xl mb-2">Sold!</h3>
                        <p className="font-medium text-lg">Final price: {formatCurrency(ended.finalPrice)}</p>
                        {user && user._id === ended.winnerId && (
                          <Link to="/orders" className="mt-4 block w-full rounded-full bg-green-700 py-3 text-sm font-bold tracking-wide text-white hover:bg-green-800 transition-all shadow-md">
                            {auction.state === 'COMPLETED' ? 'View invoice' : 'Complete checkout'}
                          </Link>
                        )}
                        {user && user._id !== ended.winnerId && (
                          <p className="mt-4 text-sm font-medium">Won by another bidder.</p>
                        )}
                      </>
                    ) : (
                      <>
                        <h3 className="font-serif text-2xl mb-2">Unsold</h3>
                        <p>{auction.bidCount ? 'The reserve price was not met.' : 'No bids were placed.'}</p>
                      </>
                    )}
                  </div>
                )}

                {isLive && !ended && <div role="status" className="mt-4 text-center text-sm">
                  {receipt && <p>{receipt}</p>}
                  {leading && <p className="font-semibold text-green-700">You are the highest bidder.</p>}
                  {!leading && receipt && <p>You have been outbid.</p>}
                </div>}
                {leading && isLive && !ended && auction.advancedFeatures?.proxyBiddingEnabled &&
                  <PrivateLimit key={id} auction={auction} />}
                {canBid && (
                  <form onSubmit={handleBid} className="mt-8 border-t border-ink/5 pt-8">
                    {auction.advancedFeatures?.proxyBiddingEnabled && (
                      <div className="mb-4">
                        <label className="flex items-center gap-2 font-medium">
                          <input type="checkbox" checked={proxy} disabled={pending}
                            onChange={e => { setProxy(e.target.checked); setBidAmount(''); }} />
                          Bid automatically
                        </label>
                        {proxy && <p className="mt-2 text-sm text-muted">Enter your private maximum. Relique bids only as much as needed to meet the reserve and beat competing bids, up to your limit. Earlier bids win ties. You can raise your maximum but cannot lower it.</p>}
                      </div>
                    )}
                    <label htmlFor="bid-amount" className="block text-sm font-semibold text-ink mb-4 text-center">{proxy ? 'Private maximum (USD)' : 'Place Your Bid'}</label>
                    
                    <div className="grid grid-cols-3 gap-2 mb-4">
                      <button type="button" onClick={() => quickBid(0)} className="rounded-xl border border-ink/10 bg-white py-3 text-sm font-medium hover:border-gold hover:text-gold transition-colors">
                        Min {formatCurrency(minNextBid)}
                      </button>
                      <button type="button" onClick={() => quickBid(auction.minIncrement)} className="rounded-xl border border-ink/10 bg-white py-3 text-sm font-medium hover:border-gold hover:text-gold transition-colors">
                        +{formatCurrency(auction.minIncrement)}
                      </button>
                      <button type="button" onClick={() => quickBid(auction.minIncrement * 4)} className="rounded-xl border border-ink/10 bg-white py-3 text-sm font-medium hover:border-gold hover:text-gold transition-colors">
                        +{formatCurrency(auction.minIncrement * 4)}
                      </button>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="relative min-w-0 flex-1">
                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/40 font-serif text-xl">$</span>
                        <input
                          id="bid-amount" type="number"
                          required disabled={pending} placeholder={String(minNextBid)}
                          step="0.01"
                          min={minNextBid}
                          value={bidAmount}
                          onChange={(e) => setBidAmount(e.target.value)}
                          className="w-full rounded-2xl border-2 border-ink/10 bg-[#fbfbfb] pl-10 pr-4 py-4 text-2xl font-medium focus:border-gold focus:ring-0 outline-none transition-all"
                        />
                      </div>
                      <button type="submit" disabled={pending} className="shrink-0 rounded-2xl bg-ink px-8 py-4 text-lg font-bold text-white hover:bg-ink/90 transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5">
                        {pending ? 'Submitting…' : proxy ? 'Set maximum' : 'Bid Now'}
                      </button>
                    </div>
                    
                    {error && (
                      <div className="mt-4 rounded-xl bg-red-50 p-3 text-center text-sm font-medium text-red-600 border border-red-100">
                        {error}
                      </div>
                    )}
                    
                    {!connected && (
                      <div className="mt-4 rounded-xl bg-amber-50 p-3 text-center text-sm font-medium text-amber-700 flex items-center justify-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-amber-500 animate-ping"></span>
                        Reconnecting to live feed...
                      </div>
                    )}
                  </form>
                )}

                {!isAuthenticated && isLive && (
                  <div className="mt-8 rounded-2xl bg-ink/5 p-6 text-center border border-ink/10">
                    <p className="font-medium text-ink">Want to participate?</p>
                    <p className="mt-1 text-sm text-ink/60 mb-4">Sign in to your buyer account to place bids.</p>
                    <Link to="/login" state={{ from: { pathname: `/auctions/${id}` } }} className="inline-block rounded-full bg-ink px-8 py-3 text-sm font-bold text-white hover:bg-ink/90 transition-colors shadow-md">
                      Sign In to Bid
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
