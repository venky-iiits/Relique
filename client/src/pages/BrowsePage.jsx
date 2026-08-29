import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listingApi } from '../api/client';
import { ListingCard } from '../components/ListingCard';
import { CATEGORIES } from '../utils/formatters';

export function BrowsePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    q: searchParams.get('q') || '',
    category: searchParams.get('category') || '',
    era: searchParams.get('era') || '',
  });

  useEffect(() => {
    setLoading(true);
    listingApi.getAll(filters)
      .then((d) => setListings(d.listings))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [filters]);

  const handleSearch = (e) => {
    e.preventDefault();
    const params = {};
    if (filters.q) params.q = filters.q;
    if (filters.category) params.category = filters.category;
    if (filters.era) params.era = filters.era;
    setSearchParams(params);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <h1 className="font-serif text-4xl">Browse Collection</h1>
      <p className="mt-2 text-muted">Explore authenticated art and antiques</p>

      <form onSubmit={handleSearch} className="mt-8 flex flex-wrap gap-4 rounded-lg border border-ink/10 bg-white p-4">
        <input
          type="text"
          placeholder="Search..."
          value={filters.q}
          onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          className="flex-1 rounded border border-ink/20 px-3 py-2 min-w-[200px]"
        />
        <select
          value={filters.category}
          onChange={(e) => setFilters({ ...filters, category: e.target.value })}
          className="rounded border border-ink/20 px-3 py-2"
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
        <input
          type="text"
          placeholder="Era (e.g. Victorian)"
          value={filters.era}
          onChange={(e) => setFilters({ ...filters, era: e.target.value })}
          className="rounded border border-ink/20 px-3 py-2"
        />
        <button type="submit" className="rounded bg-ink px-6 py-2 text-white hover:bg-ink/90">Search</button>
      </form>

      {loading ? (
        <div className="mt-12 text-center text-muted">Loading...</div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {listings.map((l) => (
            <ListingCard key={l._id} listing={l} />
          ))}
          {!listings.length && <p className="col-span-full text-center text-muted">No listings found.</p>}
        </div>
      )}
    </div>
  );
}
