import { useEffect, useState } from 'react';
import { auctionApi } from '../api/client';
import { formatCurrency } from '../utils/formatters';

export function PrivateLimit({ auction }) {
  const [limit, setLimit] = useState(null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    auctionApi.myLimit(auction._id)
      .then(data => { if (active) setLimit(data.limit); })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setPending(false); });
    return () => { active = false; };
  }, [auction._id]);

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setError('');
    try {
      const data = await auctionApi.raiseLimit(auction._id, Number(form.elements.maximum.value));
      setLimit(data.limit);
      form.reset();
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-4 rounded-xl border border-ink/10 p-4 text-sm">
      {limit && <p className="mb-2 font-medium">Your private maximum · {formatCurrency(limit)}</p>}
      <details>
        <summary className="cursor-pointer">{limit ? 'Increase maximum' : 'Set a private maximum'}</summary>
        <p className="my-2 text-muted">This only covers future competing bids. It does not change the current price or extend the timer. You cannot lower a maximum.</p>
        <form onSubmit={save} className="flex gap-2">
          <input name="maximum" aria-label="New private maximum" required type="number" step="0.01"
            min={(Math.round(Math.max(limit || 0, auction.currentBid) * 100) + 1) / 100}
            className="min-w-0 flex-1 rounded border px-3 py-2" />
          <button disabled={pending} className="rounded bg-ink px-4 py-2 text-white">Save maximum</button>
        </form>
      </details>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
