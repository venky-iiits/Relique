import { useSearchParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { auctionApi } from '../api/client';
import { ListingCard } from '../components/ListingCard';

export function AuctionsPage() {
  const [params, setParams] = useSearchParams();
  const tab = ['upcoming', 'ended'].includes(params.get('state')) ? params.get('state') : 'live';
  const [failed, setFailed] = useState(false);
  const [auctions, setAuctions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    auctionApi.getAll({ state: tab })
      .then((d) => { if (active) setAuctions(d.auctions || []); })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tab]);

  const tabs = [
    { key: 'live', label: 'Live Now', icon: '🔴' },
    { key: 'upcoming', label: 'Upcoming', icon: '⏳' },
    { key: 'ended', label: 'Past Auctions', icon: '🏛️' },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <div className="text-center mb-10">
        <h1 className="font-serif text-5xl text-ink tracking-tight">Auctions</h1>
        <p className="mt-4 text-muted text-lg font-light">Timed auctions with real-time competitive bidding</p>
      </div>

      <div className="mb-12 flex justify-center">
        <div className="inline-flex items-center gap-1 rounded-full bg-white/60 p-1 backdrop-blur-md border border-ink/5 shadow-sm">
          {tabs.map((t) => (
            <button
              key={t.key}
              aria-pressed={tab === t.key}
              onClick={() => setParams({ state: t.key })}
              className={`flex items-center gap-2 rounded-full px-2 sm:px-6 py-2.5 text-xs sm:text-sm font-medium transition-all ${
                tab === t.key 
                  ? 'bg-ink text-white shadow-md scale-100' 
                  : 'bg-transparent text-ink/60 hover:text-ink hover:bg-white/50 scale-95 hover:scale-100'
              }`}
            >
              <span aria-hidden="true" className="hidden sm:inline">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {failed ? <p role="alert" className="text-center">Could not load auctions. Please refresh to try again.</p> : loading ? (
        <div className="flex items-center justify-center py-20 text-muted">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-gold border-t-transparent"></div>
          <span className="ml-3 font-medium">Loading auctions...</span>
        </div>
      ) : (
        <>
          <div className="mb-6 flex items-center justify-between text-sm text-ink/60 font-medium">
            <p>Showing {auctions.length} lots</p>
          </div>
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {auctions.map((a) => (
              <ListingCard key={a._id} listing={a.listingId} auction={a} />
            ))}
            {!auctions.length && (
              <div className="col-span-full py-32 text-center bg-white/40 rounded-3xl border border-ink/5">
                <p className="font-serif text-3xl text-ink">No auctions found</p>
                <p className="mt-3 text-muted">{tab === 'ended' ? 'No auctions have closed yet.' : `There are currently no ${tab} auctions.`}</p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
