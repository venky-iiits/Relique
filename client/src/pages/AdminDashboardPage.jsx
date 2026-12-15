import { ValuationTerms } from '../components/ValuationTerms';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi, valuationApi } from '../api/client';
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
  const [approved, setApproved] = useState([]);
  const [experts, setExperts] = useState([]);
  const [applicants, setApplicants] = useState([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function reload() {
    const data = await adminApi.dashboard();
    setApproved(data.approved);
    setStats(data.stats);
    setAuditLogs(data.recentAudit);
    setPendingListings(data.reviews);
    setExperts(data.experts);
    setApplicants(data.applicants);
  }

  useEffect(() => { reload().catch(err => setMessage(err.message)); }, []);

  async function review(action, success) {
    setBusy(true);
    try {
      await action();
      await reload();
      setMessage(success);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  function reject(id, seller = false) {
    const reason = prompt('Reason for rejection')?.trim();
    if (reason) review(() => seller ? adminApi.verifySeller(id, 'reject', reason) : adminApi.rejectListing(id, reason), 'Review saved');
  }

  const createAuction = async (e) => {
    e.preventDefault();
    await review(async () => {
      const auction = await adminApi.createAuction({
        ...auctionForm,
        startPrice: parseFloat(auctionForm.startPrice),
        reservePrice: parseFloat(auctionForm.reservePrice) || undefined,
        minIncrement: parseFloat(auctionForm.minIncrement),
      });
      await adminApi.scheduleAuction(auction.auction._id);
      setAuctionForm({ ...auctionForm, listingId: '' });
    }, 'Auction created and scheduled');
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
        <h2 className="font-serif text-xl">Seller applications</h2>
        <div className="mt-4 space-y-3">
          {applicants.map(person => (
            <div key={person._id} className="flex flex-wrap items-center gap-3 rounded-lg border border-ink/10 bg-white p-4">
              <div className="mr-auto">{person.profile?.firstName} {person.profile?.lastName}<p className="text-sm text-muted">{person.email}</p></div>
              <button disabled={busy} className="rounded bg-ink px-3 py-2 text-sm text-white" onClick={() => review(() => adminApi.verifySeller(person._id, 'approve'), 'Seller verified')}>Verify seller</button>
              <button disabled={busy} className="text-sm text-red-700" onClick={() => reject(person._id, true)}>Reject</button>
            </div>
          ))}
          {!applicants.length && <p className="text-muted">No applications awaiting review.</p>}
        </div>
        <h2 className="mt-10 font-serif text-xl">Listing reviews</h2>
        <div className="mt-4 space-y-3">
          {pendingListings.map((l) => (
            <div key={l._id} className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-ink/10 bg-white p-4">
              <div>
                <p className="font-medium">{l.title}</p>
                <p className="text-sm capitalize text-muted">{l.category} · {l.status.replace(/_/g, ' ')}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {(l.status === 'submitted' || (['approved','pending_approval'].includes(l.status) && !l.terms?.length)) && (
                  <form className="flex flex-wrap gap-2" onSubmit={event => {
                    event.preventDefault();
                    const id = event.currentTarget.elements.expert.value;
                    review(() => adminApi.assignExpert(l._id, id), 'Expert assigned');
                  }}>
                    <select required name="expert" aria-label={`Expert for ${l.title}`} className="rounded border p-2 text-sm">
                      <option value="">Choose an expert</option>
                      {experts.map(e => <option key={e._id} value={e._id}>{e.profile?.firstName} {e.profile?.lastName} · {e.email}</option>)}
                    </select>
                    <button disabled={busy || !experts.length} className="rounded bg-ink px-3 py-1 text-sm text-white">Assign expert</button>
                  </form>
                )}
                {l.status === 'pending_approval' && l.terms?.[0]?.action === 'accept' && <button disabled={busy} onClick={() => review(() => adminApi.approveListing(l._id), 'Listing approved')} className="rounded bg-green-600 px-3 py-1 text-sm text-white">Approve</button>}
                {['submitted','pending_approval'].includes(l.status) && <button disabled={busy} onClick={() => reject(l._id)} className="rounded border px-3 py-1 text-sm text-red-700">Reject</button>}
                <Link to={`/listings/${l._id}`} className="rounded border px-3 py-1 text-sm hover:bg-ink/5">View</Link>
              </div>
              {l.status !== 'expert_review' && l.status !== 'submitted' && <ValuationTerms listing={l} admin busy={busy}
                respond={(id, data) => review(() => valuationApi.respond(id, data), 'Offer sent to seller')} />}
            </div>
          ))}
          {!pendingListings.length && <p className="text-muted">No pending listings.</p>}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="font-serif text-xl">Schedule Auction</h2>
        <form onSubmit={createAuction} className="mt-4 grid gap-4 rounded-lg border border-ink/10 bg-white p-6 sm:grid-cols-2">
          <select required aria-label="Approved listing" value={auctionForm.listingId} className="rounded border p-3 sm:col-span-2" onChange={event => {
            const selected = approved.find(l => l._id === event.target.value);
            const terms = selected?.terms[0];
            setAuctionForm({ ...auctionForm, listingId: event.target.value, startPrice: terms?.startPrice ?? '', reservePrice: terms?.reservePrice ?? '' });
          }}>
            <option value="">Select an approved listing</option>
            {approved.map(l => <option key={l._id} value={l._id}>{l.title}</option>)}
          </select>
          {auctionForm.listingId && <p className="sm:col-span-2">Agreed opening bid ${auctionForm.startPrice} · Reserve ${auctionForm.reservePrice}</p>}
          <input required type="number" placeholder="Min Increment" value={auctionForm.minIncrement} onChange={(e) => setAuctionForm({ ...auctionForm, minIncrement: e.target.value })} className="rounded border px-3 py-2" />
          <input required type="datetime-local" value={auctionForm.startTime} onChange={(e) => setAuctionForm({ ...auctionForm, startTime: e.target.value })} className="rounded border px-3 py-2" />
          <input required type="datetime-local" value={auctionForm.endTime} onChange={(e) => setAuctionForm({ ...auctionForm, endTime: e.target.value })} className="rounded border px-3 py-2" />
          <button type="submit" disabled={busy} className="rounded bg-ink py-2 text-white sm:col-span-2">Create & Schedule Auction</button>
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
