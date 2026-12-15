import { Link } from 'react-router-dom';
import { formatCurrency as money, formatDateTime } from '../utils/formatters';

const labels = { offer: 'Offer', request: 'Seller request', accept: 'Accepted', withdraw: 'Withdrawn' };

export function ValuationTerms({ listing, admin = false, busy, respond }) {
  const current = listing.terms?.[0];
  if (!current) return null;
  const sellerTurn = !admin && listing.status === 'seller_review';
  const adminTurn = admin && listing.status === 'negotiating';
  const send = (action, values = {}) => respond(listing._id, { action, revision: current._id, ...values });

  function propose(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    send(admin ? 'offer' : 'request', {
      startPrice: Number(fields.get('opening')), reservePrice: Number(fields.get('reserve')),
      note: fields.get('note'),
    });
  }

  return (
    <div className="w-full space-y-3 rounded-lg bg-ink/5 p-4 text-sm">
      <div className="flex flex-wrap justify-between gap-2">
        <span>Expert estimate · {money(listing.estimatedValue.low)} – {money(listing.estimatedValue.high)}</span>
        <Link className="underline" to={`/listings/${listing._id}`}>View expert report</Link>
      </div>
      <p className="font-medium">{labels[current.action]} · Opening bid {money(current.startPrice)} · Reserve {money(current.reservePrice)}</p>
      {current.note && <p className="break-words">{current.note}</p>}
      {listing.status === 'negotiating' && !admin && <p>Waiting for the admin to respond to your request.</p>}
      {listing.status === 'pending_approval' && !admin && <p>Terms accepted. Awaiting final approval.</p>}
      {listing.terms.length > 1 && <details>
        <summary className="cursor-pointer">Previous terms</summary>
        {listing.terms.slice(1).map(t => <p key={t._id} className="mt-2 break-words">
          {formatDateTime(t.at)} · {labels[t.action]} · Opening {money(t.startPrice)} · Reserve {money(t.reservePrice)} {t.note}
        </p>)}
      </details>}
      {sellerTurn && <button disabled={busy} onClick={() => send('accept')} className="rounded bg-ink px-4 py-2 text-white">Accept these prices</button>}
      {(sellerTurn || adminTurn) && <details open={adminTurn}>
        <summary className="cursor-pointer font-medium">{admin ? 'Respond to seller' : 'Request different prices'}</summary>
        <form key={current._id} onSubmit={propose} className="mt-3 flex flex-wrap items-end gap-3">
          {['opening', 'reserve'].map(field => <label key={field} className="capitalize">{field} (USD)
            <input className="mt-1 block w-36 rounded border bg-white p-2" type="number" min="0.01" step="0.01" required name={field}
              defaultValue={field === 'opening' ? current.startPrice : current.reservePrice} />
          </label>)}
          <label className="grow">Note (optional)<input name="note" maxLength={500} className="mt-1 block w-full rounded border bg-white p-2" /></label>
          <button disabled={busy} className="rounded bg-ink px-4 py-2 text-white">{admin ? 'Send offer for acceptance' : 'Send request'}</button>
        </form>
      </details>}
      {!admin && ['seller_review','negotiating'].includes(listing.status) &&
        <button disabled={busy} className="text-red-700" onClick={() => {
          if (window.confirm('Withdraw this listing and end negotiations?')) send('withdraw');
        }}>Withdraw listing</button>}
    </div>
  );
}
