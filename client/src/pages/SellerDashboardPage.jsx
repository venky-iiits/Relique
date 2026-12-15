import { ValuationTerms } from '../components/ValuationTerms';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { listingApi, valuationApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatDate } from '../utils/formatters';

export function SellerDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const verified = user.sellerVerification?.status === 'verified';
  const [listings, setListings] = useState([]);

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  async function relist(id) {
    setBusy(true);
    try {
      const { listing } = await listingApi.relist(id);
      if (['draft', 'rejected'].includes(listing.status)) navigate('/seller/edit/' + listing._id);
      else setMessage('You already started a new sale for this item.');
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function respond(id, data) {
    setBusy(true);
    try {
      const result = await valuationApi.respond(id, data);
      setListings((await listingApi.getMine()).listings);
      setMessage(result.status === 'withdrawn' ? 'Listing withdrawn.' : 'Response saved.');
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    listingApi.getMine().then((d) => setListings(d.listings)).catch(err => setMessage(err.message));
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
        {verified ? <Link to="/seller/submit" className="rounded bg-ink px-4 py-2 text-white hover:bg-ink/90">
          Submit New Item
        </Link> : <Link to="/profile" className="underline">Check seller verification</Link>}
      </div>

      {message && <p role="status" className="mt-5">{message}</p>}
      {listings.filter(l => ['seller_review','negotiating','pending_approval'].includes(l.status) && l.terms?.length).map(l => (
        <section key={l._id} className="mt-6 rounded-lg border border-ink/10 bg-white p-5">
          <h2 className="mb-3 font-serif text-xl">{l.title}</h2>
          <ValuationTerms listing={l} busy={busy} respond={respond} />
        </section>
      ))}
      <div className="mt-8 overflow-x-auto rounded-lg border border-ink/10 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-ink/10 bg-ink/5">
            <tr>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {listings.map((l) => (
              <tr key={l._id}>
                <td className="px-4 py-3 font-medium">{l.title}
                  {l.relistedFrom && <Link className="block text-xs underline" to={`/listings/${l.relistedFrom}`}>Previous lot</Link>}
                  {l.rejectionReason && <p className="mt-1 text-sm text-red-700">{l.rejectionReason}</p>}
                </td>
                <td className="px-4 py-3 capitalize">{l.category}</td>
                <td className={`px-4 py-3 capitalize ${statusColor(l.status)}`}>{l.status.replace(/_/g, ' ')}</td>
                <td className="px-4 py-3 text-muted">{formatDate(l.createdAt)}</td>
                <td className="px-4 py-3">
                  {verified && ['draft','rejected'].includes(l.status) &&
                    <Link className="mr-3 underline" to={`/seller/edit/${l._id}`}>{l.status === 'draft' ? 'Resume draft' : 'Revise and resubmit'}</Link>}
                  {verified && l.status === 'unsold' && !listings.some(row => row.relistedFrom === l._id) &&
                    <button disabled={busy} onClick={() => relist(l._id)} className="mr-3 underline">Relist item</button>}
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
