import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi, listingApi } from '../api/client';
import { formatDate, formatDateTime } from '../utils/formatters';

export function AdminDashboardPage() {
  const [stats, setStats] = useState(null);
  const [pendingListings, setPendingListings] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auctionForm, setAuctionForm] = useState({
    listingId: '',
    startPrice: '',
    reservePrice: '',
    minIncrement: '10',
    startTime: '',
    endTime: '',
  });
  const [expertId, setExpertId] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    adminApi.dashboard().then((d) => {
      setStats(d.stats);
      setAuditLogs(d.recentAudit || []);
    }).catch(console.error);
    listingApi.getAll({ status: 'pending_approval' }).then((d) => setPendingListings(d.listings)).catch(console.error);
  }, []);

  const approve = async (id) => {
    await adminApi.approveListing(id);
    setMessage('Listing approved');
    listingApi.getAll({ status: 'pending_approval' }).then((d) => setPendingListings(d.listings));
  };

  const reject = async (id) => {
    const reason = prompt('Rejection reason:');
    if (reason) {
      await adminApi.rejectListing(id, reason);
      setMessage('Listing rejected');
      listingApi.getAll({ status: 'pending_approval' }).then((d) => setPendingListings(d.listings));
    }
  };

  const assignExpert = async (listingId) => {
    if (!expertId) return;
    await adminApi.assignExpert(listingId, expertId);
    setMessage('Expert assigned');
  };

  const createAuction = async (e) => {
    e.preventDefault();
    const auction = await adminApi.createAuction({
      ...auctionForm,
      startPrice: parseFloat(auctionForm.startPrice),
      reservePrice: parseFloat(auctionForm.reservePrice) || undefined,
      minIncrement: parseFloat(auctionForm.minIncrement),
    });
    await adminApi.scheduleAuction(auction.auction._id);
    setMessage('Auction created and scheduled');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <h1 className="font-serif text-3xl">Admin Dashboard</h1>
      {message && <p className="mt-2 text-sm text-gold">{message}</p>}

      {stats && (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Pending Listings', value: stats.pendingListings },
            { label: 'Live Auctions', value: stats.liveAuctions },
            { label: 'Pending Payments', value: stats.pendingPayments },
            { label: 'Total Users', value: stats.totalUsers },
          ].map((s) => (
            <div key={s.label} className="rounded-lg border border-ink/10 bg-white p-6">
              <p className="text-sm text-muted">{s.label}</p>
              <p className="mt-1 font-serif text-3xl">{s.value}</p>
            </div>
          ))}
        </div>
      )}

      <section className="mt-12">
        <h2 className="font-serif text-xl">Pending Approvals</h2>
        <div className="mt-4 space-y-3">
          {pendingListings.map((l) => (
            <div key={l._id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-ink/10 bg-white p-4">
              <div>
                <p className="font-medium">{l.title}</p>
                <p className="text-sm capitalize text-muted">{l.category} · {l.status}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input placeholder="Expert User ID" value={expertId} onChange={(e) => setExpertId(e.target.value)} className="rounded border px-2 py-1 text-sm w-48" />
                <button onClick={() => assignExpert(l._id)} className="rounded border px-3 py-1 text-sm hover:bg-ink/5">Assign Expert</button>
                <button onClick={() => approve(l._id)} className="rounded bg-green-600 px-3 py-1 text-sm text-white">Approve</button>
                <button onClick={() => reject(l._id)} className="rounded bg-red-600 px-3 py-1 text-sm text-white">Reject</button>
                <Link to={`/listings/${l._id}`} className="rounded border px-3 py-1 text-sm hover:bg-ink/5">View</Link>
              </div>
            </div>
          ))}
          {!pendingListings.length && <p className="text-muted">No pending listings.</p>}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="font-serif text-xl">Schedule Auction</h2>
        <form onSubmit={createAuction} className="mt-4 grid gap-4 rounded-lg border border-ink/10 bg-white p-6 sm:grid-cols-2">
          <input required placeholder="Listing ID" value={auctionForm.listingId} onChange={(e) => setAuctionForm({ ...auctionForm, listingId: e.target.value })} className="rounded border px-3 py-2 sm:col-span-2" />
          <input required type="number" placeholder="Start Price" value={auctionForm.startPrice} onChange={(e) => setAuctionForm({ ...auctionForm, startPrice: e.target.value })} className="rounded border px-3 py-2" />
          <input type="number" placeholder="Reserve Price" value={auctionForm.reservePrice} onChange={(e) => setAuctionForm({ ...auctionForm, reservePrice: e.target.value })} className="rounded border px-3 py-2" />
          <input required type="number" placeholder="Min Increment" value={auctionForm.minIncrement} onChange={(e) => setAuctionForm({ ...auctionForm, minIncrement: e.target.value })} className="rounded border px-3 py-2" />
          <input required type="datetime-local" value={auctionForm.startTime} onChange={(e) => setAuctionForm({ ...auctionForm, startTime: e.target.value })} className="rounded border px-3 py-2" />
          <input required type="datetime-local" value={auctionForm.endTime} onChange={(e) => setAuctionForm({ ...auctionForm, endTime: e.target.value })} className="rounded border px-3 py-2" />
          <button type="submit" className="rounded bg-ink py-2 text-white sm:col-span-2">Create & Schedule Auction</button>
        </form>
      </section>

      <section className="mt-12">
        <h2 className="font-serif text-xl">Recent Audit Logs</h2>
        <div className="mt-4 overflow-hidden rounded-lg border border-ink/10">
          <table className="w-full text-left text-sm">
            <thead className="bg-ink/5">
              <tr>
                <th className="px-4 py-2">Action</th>
                <th className="px-4 py-2">Entity</th>
                <th className="px-4 py-2">Actor</th>
                <th className="px-4 py-2">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/10 bg-white">
              {auditLogs.map((log) => (
                <tr key={log._id}>
                  <td className="px-4 py-2">{log.action}</td>
                  <td className="px-4 py-2">{log.entityType}</td>
                  <td className="px-4 py-2">{log.actorId?.email || 'System'}</td>
                  <td className="px-4 py-2 text-muted">{formatDateTime(log.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
