import { formatDate } from '../utils/formatters';

export function ProvenanceTimeline({ events = [] }) {
  if (!events.length) {
    return <p className="text-sm text-muted">No provenance records available.</p>;
  }

  const sorted = [...events].sort((a, b) => new Date(b.date) - new Date(a.date));

  return (
    <div className="relative border-l-2 border-gold/30 pl-6">
      {sorted.map((event, i) => (
        <div key={event._id || i} className="relative mb-6 pb-2">
          <div className="absolute -left-[31px] top-1 h-3 w-3 rounded-full bg-gold" />
          <p className="text-xs uppercase tracking-wider text-muted">{formatDate(event.date)}</p>
          <p className="mt-1 font-medium">{event.owner}</p>
          {event.source && <p className="text-sm text-muted">Source: {event.source}</p>}
          {event.location && <p className="text-sm text-muted">Location: {event.location}</p>}
          {event.description && <p className="mt-1 text-sm">{event.description}</p>}
          {event.verified && (
            <span className="mt-1 inline-block rounded bg-green-100 px-2 py-0.5 text-xs text-green-700">Verified</span>
          )}
        </div>
      ))}
    </div>
  );
}
