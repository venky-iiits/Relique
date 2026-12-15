import { useState } from 'react';
import { Link } from 'react-router-dom';
import { adminApi } from '../api/client';
import { formatCurrency, formatDateTime } from '../utils/formatters';

function localTime(value) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

function ScheduleFields({ auction }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <label>Opening time
        <input name="startTime" required type="datetime-local" step="1" defaultValue={localTime(auction?.startTime)} className="mt-1 block w-full rounded border p-2" />
      </label>
      <label>Closing time
        <input name="endTime" required type="datetime-local" step="1" defaultValue={localTime(auction?.endTime)} className="mt-1 block w-full rounded border p-2" />
      </label>
      <label>Bid increment (USD)
        <input name="minIncrement" required type="number" min="1" step="0.01" defaultValue={auction?.minIncrement ?? 10} className="mt-1 block w-full rounded border p-2" />
      </label>
      <label className="flex items-center gap-2 sm:col-span-3">
        <input type="checkbox" name="proxyBiddingEnabled" defaultChecked={auction?.advancedFeatures?.proxyBiddingEnabled ?? true} />
        Allow automatic bids up to a private maximum
      </label>
      <label className="flex items-center gap-2 sm:col-span-3">
        <input type="checkbox" name="antiSnipingEnabled" defaultChecked={auction?.advancedFeatures?.antiSnipingEnabled ?? true} />
        Reset the clock to 2 minutes for bids in the final 2 minutes
      </label>
    </div>
  );
}

export function AuctionSchedule({ approved, schedule, reload }) {
  const [listingId, setListingId] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const available = approved.filter(l => !schedule.some(a => a.listingId?._id === l._id));
  const terms = available.find(l => l._id === listingId)?.terms[0];
  const button = 'rounded bg-ink px-4 py-2 text-white disabled:opacity-50';

  async function submit(event, existing) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const start = new Date(data.get('startTime'));
    const end = new Date(data.get('endTime'));
    if (!(start > new Date()) || !(end > start)) {
      setMessage('Choose a future opening time and a later closing time.');
      return;
    }
    const values = { proxyBiddingEnabled: data.has('proxyBiddingEnabled'), antiSnipingEnabled: data.has('antiSnipingEnabled'), startTime: start.toISOString(), endTime: end.toISOString(), minIncrement: Number(data.get('minIncrement')) };
    const draftOnly = event.nativeEvent.submitter?.value === 'draft';
    setBusy(true);
    setMessage('');
    try {
      const auction = existing || (await adminApi.createAuction({
        ...values, listingId, startPrice: terms.startPrice, reservePrice: terms.reservePrice,
      })).auction;
      if (!existing) {
        setListingId('');
        form.reset();
      }
      if (!draftOnly) await adminApi.scheduleAuction(auction._id, { ...values, version: auction.version });
      setMessage(draftOnly ? 'Draft saved. Review it below before publishing.' : 'Schedule published.');
    } catch (err) {
      setMessage(err.message);
    } finally {
      try { await reload(); } catch { setMessage('Could not refresh the schedule. Reload before retrying.'); }
      setBusy(false);
    }
  }

  return (
    <section className="mt-12 space-y-4 text-sm">
      <h2 className="font-serif text-xl">Auction schedule</h2>
      <p className="text-muted">All times are local to {Intl.DateTimeFormat().resolvedOptions().timeZone}. Published times can change until bidding opens.</p>
      {message && <p role="status" className="rounded bg-gold/10 p-3">{message}</p>}
      {available.length > 0 ? (
        <form onSubmit={submit} className="space-y-4 rounded-lg border border-ink/10 bg-white p-5">
          <select required aria-label="Approved listing" className="w-full rounded border p-3" value={listingId} onChange={e => setListingId(e.target.value)}>
            <option value="">Select an approved listing</option>
            {available.map(l => <option key={l._id} value={l._id}>{l.title}</option>)}
          </select>
          {terms && <p>Agreed opening bid {formatCurrency(terms.startPrice)} · Reserve {formatCurrency(terms.reservePrice)}</p>}
          <ScheduleFields />
          <div className="flex gap-3">
            <button disabled={busy} value="draft" className="rounded border px-4 py-2">Save draft</button>
            <button disabled={busy} value="publish" className={button}>Create and schedule</button>
          </div>
        </form>
      ) : <p className="text-muted">No new listings ready to schedule.</p>}
      {schedule.map(a => (
        <article key={a._id + ':' + a.version} className="rounded-lg border border-ink/10 bg-white p-5">
          <div className="flex flex-wrap justify-between gap-2">
            <h3 className="font-medium">{a.listingId?.title} · {a.state}</h3>
            {a.state !== 'DRAFT' && <Link className="underline" to={`/auctions/${a._id}`}>View room</Link>}
          </div>
          <p className="mt-1 text-muted">{formatDateTime(a.startTime)} – {formatDateTime(a.endTime)} · {formatCurrency(a.minIncrement)} increments</p>
          {['DRAFT', 'SCHEDULED'].includes(a.state) && <details className="mt-3">
            <summary className="cursor-pointer">{a.state === 'DRAFT' ? 'Review and publish' : 'Change schedule'}</summary>
            <form className="mt-3 space-y-3" onSubmit={e => submit(e, a)}>
              <ScheduleFields auction={a} />
              <button disabled={busy} className={button}>{a.state === 'DRAFT' ? 'Publish schedule' : 'Save changes'}</button>
            </form>
          </details>}
        </article>
      ))}
    </section>
  );
}
