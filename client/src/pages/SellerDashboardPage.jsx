import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listingApi } from '../api/client';
import { formatDate } from '../utils/formatters';

export function SellerDashboardPage() {
  const [listings, setListings] = useState([]);

  useEffect(() => {
    listingApi.getMine().then((d) => setListings(d.listings)).catch(console.error);
  }, []);

  const statusColor = (status) => {
    const map = {
      approved: 'text-green-600',
      rejected: 'text-red-600',
      submitted: 'text-amber-600',
      in_auction: 'text-gold',
      sold: 'text-green-700',
    };
    return map[status] || 'text-muted';
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-serif text-3xl">Seller Dashboard</h1>
          <p className="mt-2 text-muted">Manage your submissions</p>
        </div>
        <Link to="/seller/submit" className="rounded bg-ink px-4 py-2 text-white hover:bg-ink/90">
          Submit New Item
        </Link>
      </div>

      <div className="mt-8 overflow-hidden rounded-lg border border-ink/10 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-ink/10 bg-ink/5">
            <tr>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Submitted</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {listings.map((l) => (
              <tr key={l._id}>
                <td className="px-4 py-3 font-medium">{l.title}</td>
                <td className="px-4 py-3 capitalize">{l.category}</td>
                <td className={`px-4 py-3 capitalize ${statusColor(l.status)}`}>{l.status.replace(/_/g, ' ')}</td>
                <td className="px-4 py-3 text-muted">{formatDate(l.createdAt)}</td>
                <td className="px-4 py-3">
                  <Link to={`/listings/${l._id}`} className="text-gold hover:underline">View</Link>
                </td>
              </tr>
            ))}
            {!listings.length && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted">No listings yet. Submit your first item.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
