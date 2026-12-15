import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listingApi } from '../api/client';
import { ListingCard } from '../components/ListingCard';
import { CATEGORIES } from '../utils/formatters';

export function BrowsePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [listings, setListings] = useState([]);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  
  const [filters, setFilters] = useState({
    q: searchParams.get('q') || '',
    category: searchParams.get('category') || '',
    era: searchParams.get('era') || '',
    minPrice: searchParams.get('minPrice') || '',
    maxPrice: searchParams.get('maxPrice') || '',
    sort: searchParams.get('sort') || 'newest',
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    listingApi.getAll({
      q: searchParams.get('q') || '',
      category: searchParams.get('category') || '',
      era: searchParams.get('era') || '',
      minPrice: searchParams.get('minPrice') || '',
      maxPrice: searchParams.get('maxPrice') || '',
      sort: searchParams.get('sort') || 'newest'
    })
      .then((d) => { if (active) setListings(d.listings); })
      .catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [searchParams]);

  const handleSearch = (e) => {
    e.preventDefault();
    const params = {};
    if (filters.q) params.q = filters.q;
    if (filters.category) params.category = filters.category;
    if (filters.era) params.era = filters.era;
    if (filters.minPrice) params.minPrice = filters.minPrice;
    if (filters.maxPrice) params.maxPrice = filters.maxPrice;
    if (filters.sort && filters.sort !== 'newest') params.sort = filters.sort;
    setSearchParams(params);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <div className="text-center mb-10">
        <h1 className="font-serif text-5xl text-ink tracking-tight">Browse Collection</h1>
        <p className="mt-4 text-muted text-lg font-light">Explore authenticated fine art and rare antiques</p>
      </div>

      <form 
        onSubmit={handleSearch} 
        className="mb-12 mx-auto max-w-6xl rounded-2xl bg-white/60 backdrop-blur-md border border-ink/5 p-4 shadow-[0_8px_30px_rgb(0,0,0,0.04)] flex flex-wrap items-end gap-4"
      >
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-medium text-ink/70 mb-1 ml-1">Search</label>
          <input
            type="text"
            placeholder="Search artists, items..."
            value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            className="w-full rounded-xl border border-ink/10 bg-white/80 px-4 py-2.5 text-sm focus:border-gold focus:ring-1 focus:ring-gold outline-none transition-all placeholder:text-ink/30"
          />
        </div>

        <div className="w-full sm:w-auto min-w-[160px]">
          <label className="block text-xs font-medium text-ink/70 mb-1 ml-1">Category</label>
          <select
            value={filters.category}
            onChange={(e) => setFilters({ ...filters, category: e.target.value })}
            className="w-full rounded-xl border border-ink/10 bg-white/80 px-4 py-2.5 text-sm focus:border-gold focus:ring-1 focus:ring-gold outline-none transition-all"
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>

        <div className="w-full sm:w-auto min-w-[200px]">
          <label className="block text-xs font-medium text-ink/70 mb-1 ml-1">Price Range</label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              placeholder="Min"
              value={filters.minPrice}
              onChange={(e) => setFilters({ ...filters, minPrice: e.target.value })}
              className="w-full rounded-xl border border-ink/10 bg-white/80 px-3 py-2.5 text-sm focus:border-gold focus:ring-1 focus:ring-gold outline-none transition-all placeholder:text-ink/30"
            />
            <span className="text-ink/30">-</span>
            <input
              type="number"
              placeholder="Max"
              value={filters.maxPrice}
              onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value })}
              className="w-full rounded-xl border border-ink/10 bg-white/80 px-3 py-2.5 text-sm focus:border-gold focus:ring-1 focus:ring-gold outline-none transition-all placeholder:text-ink/30"
            />
          </div>
        </div>

        <div className="w-full sm:w-auto min-w-[160px]">
          <label className="block text-xs font-medium text-ink/70 mb-1 ml-1">Sort by</label>
          <select
            value={filters.sort}
            onChange={(e) => setFilters({ ...filters, sort: e.target.value })}
            className="w-full rounded-xl border border-ink/10 bg-white/80 px-4 py-2.5 text-sm focus:border-gold focus:ring-1 focus:ring-gold outline-none transition-all"
          >
            <option value="newest">Newest Arrivals</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>

        <button 
          type="submit" 
          className="w-full sm:w-auto rounded-xl bg-ink px-8 py-2.5 text-sm font-medium text-white hover:bg-ink/90 transition-all shadow-md shrink-0"
        >
          Apply
        </button>
      </form>

      {failed ? <p role="alert" className="text-center">Could not load the collection. Please refresh to try again.</p> : loading ? (
        <div className="flex items-center justify-center py-20 text-muted">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-gold border-t-transparent"></div>
          <span className="ml-3 font-medium">Loading collection...</span>
        </div>
      ) : (
        <>
          <div className="mb-6 flex items-center justify-between text-sm text-ink/60 font-medium">
            <p>Showing {listings.length} results</p>
          </div>
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {listings.map((l) => (
              <ListingCard key={l._id} listing={l} />
            ))}
            {!listings.length && (
              <div className="col-span-full py-32 text-center bg-white/40 rounded-3xl border border-ink/5">
                <p className="font-serif text-3xl text-ink">No items found</p>
                <p className="mt-3 text-muted">Try adjusting your filters or search terms.</p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
