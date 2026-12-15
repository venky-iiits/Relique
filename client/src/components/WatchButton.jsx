import { useEffect, useState } from 'react';
import { watchlistApi } from '../api/client';

export function WatchButton({ listingId, onRemove }) {
  const [watching, setWatching] = useState(onRemove ? true : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (onRemove) return;
    let active = true;
    watchlistApi.check(listingId).then(data => {
      if (active) setWatching(data.isWatching);
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [listingId, onRemove]);

  async function toggle() {
    setBusy(true);
    setError('');
    try {
      const action = watching ? watchlistApi.remove : watchlistApi.add;
      const data = await action({ listingId });
      setWatching(data.isWatching);
      if (!data.isWatching) onRemove?.(listingId);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3">
      <button disabled={busy || watching === null} aria-pressed={!!watching} onClick={toggle}
        className="rounded-full border border-ink/20 px-4 py-2 text-sm hover:bg-gold/10 disabled:opacity-60">
        {onRemove ? 'Remove from watchlist' : watching ? '♥ Watching' : '♡ Add to watchlist'}
      </button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
