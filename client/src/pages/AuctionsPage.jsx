import { useEffect, useState } from 'react';
import { auctionApi } from '../api/client';
import { ListingCard } from '../components/ListingCard';

export function AuctionsPage() {
  const [tab, setTab] = useState('live');
  const [auctions, setAuctions] = useState([]);

  useEffect(() => {
    auctionApi.getAll({ state: tab }).then((d) => setAuctions(d.auctions || [])).catch(console.error);
  }, [tab]);

  const tabs = [
    { key: 'live', label: 'Live Now' },
    { key: 'upcoming', label: 'Upcoming' },
    { key: 'ended', label: 'Past' },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <h1 className="font-serif text-4xl">Auctions</h1>
      <p className="mt-2 text-muted">Timed auctions with real-time bidding</p>

      <div className="mt-8 flex gap-2">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-full px-4 py-2 text-sm ${tab === t.key ? 'bg-ink text-white' : 'bg-white border border-ink/20 hover:bg-ink/5'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {auctions.map((a) => (
          <ListingCard key={a._id} listing={a.listingId} auction={a} />
        ))}
        {!auctions.length && <p className="col-span-full text-center text-muted">No auctions in this category.</p>}
      </div>
    </div>
  );
}
