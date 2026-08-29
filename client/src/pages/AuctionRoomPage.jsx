import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { auctionApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { CountdownTimer } from '../components/CountdownTimer';
import { BidHistory } from '../components/BidHistory';
import { formatCurrency, getPrimaryImage, AUCTION_STATE_LABELS } from '../utils/formatters';

export function AuctionRoomPage() {
  const { id } = useParams();
  const { user, isAuthenticated, hasRole } = useAuth();
  const { joinAuction, placeBid, connected } = useSocket();
  const [auction, setAuction] = useState(null);
  const [bidHistory, setBidHistory] = useState([]);
  const [minNextBid, setMinNextBid] = useState(0);
  const [bidAmount, setBidAmount] = useState('');
  const [serverNow, setServerNow] = useState(null);
  const [error, setError] = useState('');
  const [ended, setEnded] = useState(null);

  const loadAuction = useCallback(async () => {
    const data = await auctionApi.getOne(id);
    setAuction(data.auction);
    setBidHistory(data.bidHistory || []);
    setMinNextBid(data.minNextBid);
    setServerNow(data.serverNow);
    setBidAmount(String(data.minNextBid));
  }, [id]);

  useEffect(() => {
    loadAuction().catch(console.error);
  }, [loadAuction]);

  useEffect(() => {
    const cleanup = joinAuction(id, {
      'auction:state': (data) => {
        setAuction(data.auction);
        setBidHistory(data.bidHistory || []);
        setMinNextBid(data.minNextBid);
        setServerNow(data.serverNow);
        setBidAmount(String(data.minNextBid));
      },
      'bid:placed': (data) => {
        setAuction(data.auction);
        setBidHistory((prev) => [data.bid, ...prev.filter((b) => b._id !== data.bid._id)].slice(0, 20));
        setMinNextBid(data.minNextBid);
        setBidAmount(String(data.minNextBid));
        setError('');
      },
      'bid:accepted': (data) => {
        setAuction(data.auction);
        setMinNextBid(data.minNextBid);
        setBidAmount(String(data.minNextBid));
        setError('');
      },
      'bid:rejected': (data) => setError(data.reason),
      'auction:countdown': (data) => {
        if (data.auctionId === id) setServerNow(data.serverNow);
      },
      'auction:ended': (data) => setEnded(data),
    });
    return cleanup;
  }, [id, joinAuction]);

  const handleBid = (e) => {
    e.preventDefault();
    setError('');
    const amount = parseFloat(bidAmount);
    if (isNaN(amount) || amount < minNextBid) {
      setError(`Minimum bid is ${formatCurrency(minNextBid)}`);
      return;
    }
    if (connected) {
      placeBid(id, amount);
    } else {
      auctionApi.placeBid(id, amount).then(loadAuction).catch((err) => setError(err.message));
    }
  };

  const quickBid = (increment) => {
    setBidAmount(String(minNextBid + increment));
  };

  if (!auction) return <div className="py-20 text-center">Loading auction room...</div>;

  const listing = auction.listingId;
  const isLive = ['LIVE', 'EXTENDED'].includes(auction.state);
  const canBid = isAuthenticated && hasRole('buyer', 'admin') && isLive && !ended;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-4 flex items-center gap-2 text-sm text-muted">
        <Link to="/auctions" className="hover:text-gold">Auctions</Link>
        <span>/</span>
        <span>{listing?.title}</span>
      </div>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="overflow-hidden rounded-lg bg-ink/5">
            <img src={getPrimaryImage(listing)} alt={listing?.title} className="aspect-video w-full object-cover" />
          </div>
          <div className="mt-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs uppercase tracking-widest text-gold">Lot</p>
                <h1 className="font-serif text-3xl">{listing?.title}</h1>
                <p className="mt-1 text-muted">{listing?.category} · {listing?.era}</p>
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-medium uppercase ${isLive ? 'bg-green-100 text-green-700' : 'bg-ink/10 text-muted'}`}>
                {AUCTION_STATE_LABELS[auction.state]}
              </span>
            </div>
          </div>

          <div className="mt-8">
            <h2 className="font-serif text-xl">Bid History</h2>
            <div className="mt-4 rounded-lg border border-ink/10 bg-white p-4">
              <BidHistory bids={bidHistory} />
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <CountdownTimer endTime={auction.endTime} serverNow={serverNow} />

          <div className="rounded-lg border border-ink/10 bg-white p-6">
            <p className="text-xs uppercase tracking-widest text-muted">Current Bid</p>
            <p className="font-serif text-4xl text-gold">{formatCurrency(auction.currentBid || auction.startPrice)}</p>
            <p className="mt-1 text-sm text-muted">{auction.bidCount} bids · Min increment {formatCurrency(auction.minIncrement)}</p>
            {auction.reservePrice > 0 && (
              <p className="mt-2 text-xs text-muted">
                Reserve {auction.reserveMet ? 'met ✓' : 'not yet met'} ({formatCurrency(auction.reservePrice)})
              </p>
            )}
          </div>

          {ended && (
            <div className={`rounded-lg p-4 text-center ${ended.sold ? 'bg-green-50 text-green-800' : 'bg-ink/5 text-muted'}`}>
              {ended.sold ? (
                <>
                  <p className="font-serif text-xl">Sold!</p>
                  <p className="mt-1">Final price: {formatCurrency(ended.finalPrice)}</p>
                  {ended.orderId && user?._id === ended.winnerId && (
                    <Link to="/orders" className="mt-3 inline-block rounded bg-gold px-4 py-2 text-ink">View Order & Pay</Link>
                  )}
                </>
              ) : (
                <p>Auction ended — Reserve not met</p>
              )}
            </div>
          )}

          {canBid && (
            <form onSubmit={handleBid} className="rounded-lg border border-gold/30 bg-gold/5 p-6">
              <label className="text-xs uppercase tracking-widest text-muted">Your Bid</label>
              <div className="mt-2 flex gap-2">
                <input
                  type="number"
                  step="0.01"
                  min={minNextBid}
                  value={bidAmount}
                  onChange={(e) => setBidAmount(e.target.value)}
                  className="flex-1 rounded border border-ink/20 px-3 py-2 text-lg"
                />
                <button type="submit" className="rounded bg-ink px-6 py-2 font-medium text-white hover:bg-ink/90">
                  Bid
                </button>
              </div>
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => quickBid(0)} className="rounded border border-ink/20 px-3 py-1 text-xs hover:bg-white">
                  Min {formatCurrency(minNextBid)}
                </button>
                <button type="button" onClick={() => quickBid(auction.minIncrement)} className="rounded border border-ink/20 px-3 py-1 text-xs hover:bg-white">
                  +{formatCurrency(auction.minIncrement)}
                </button>
                <button type="button" onClick={() => quickBid(auction.minIncrement * 5)} className="rounded border border-ink/20 px-3 py-1 text-xs hover:bg-white">
                  +{formatCurrency(auction.minIncrement * 5)}
                </button>
              </div>
              {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
              {!connected && <p className="mt-2 text-xs text-amber-600">Reconnecting to live feed...</p>}
            </form>
          )}

          {!isAuthenticated && isLive && (
            <div className="rounded-lg border border-ink/10 p-4 text-center">
              <p className="text-sm text-muted">Sign in as a buyer to place bids</p>
              <Link to="/login" className="mt-2 inline-block text-gold hover:underline">Sign In</Link>
            </div>
          )}

          <Link to={`/listings/${listing?._id}`} className="block text-center text-sm text-gold hover:underline">
            View full listing details →
          </Link>
        </div>
      </div>
    </div>
  );
}
