import { useEffect, useState } from 'react';
import { getTimeRemaining } from '../utils/formatters';

export function CountdownTimer({ endTime, serverNow, upcoming = false }) {
  const [remaining, setRemaining] = useState(getTimeRemaining(endTime));

  useEffect(() => {
    if (serverNow) {
      const offset = new Date(serverNow) - Date.now();
      const tick = () => {
        const adjustedNow = Date.now() + offset;
        const diff = new Date(endTime) - adjustedNow;
        if (diff <= 0) {
          setRemaining({ hours: 0, minutes: 0, seconds: 0, total: 0 });
          return;
        }
        setRemaining({
          hours: Math.floor(diff / 3600000),
          minutes: Math.floor((diff % 3600000) / 60000),
          seconds: Math.floor((diff % 60000) / 1000),
          total: diff,
        });
      };
      tick();
      const id = setInterval(tick, 1000);
      return () => clearInterval(id);
    }

    const id = setInterval(() => setRemaining(getTimeRemaining(endTime)), 1000);
    return () => clearInterval(id);
  }, [endTime, serverNow]);

  const pad = (n) => String(n).padStart(2, '0');
  const urgent = remaining.total > 0 && remaining.total < 300000;

  return (
    <div className={`rounded-lg border p-4 text-center ${urgent ? 'border-red-300 bg-red-50' : 'border-gold/30 bg-gold/5'}`}>
      <p className="text-xs uppercase tracking-widest text-ink/70">{upcoming ? 'Bidding opens in' : 'Time remaining'}</p>
      <p className={`mt-2 font-serif text-3xl tabular-nums ${urgent ? 'text-red-600' : 'text-ink'}`}>
        {remaining.total <= 0 ? (upcoming ? 'Opening…' : 'Ended') : `${pad(remaining.hours)}:${pad(remaining.minutes)}:${pad(remaining.seconds)}`}
      </p>
    </div>
  );
}
