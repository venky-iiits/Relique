import { Link } from 'react-router-dom';
import { useNotifications } from '../context/NotificationContext';
import { formatDateTime } from '../utils/formatters';

function destination({ payload, type }) {
  if (payload?.orderId) return '/orders';
  if (payload?.auctionId) return `/auctions/${payload.auctionId}`;
  if (type === 'expert_assigned') return '/expert/assignments';
  if (payload?.listingId) return '/seller/dashboard';
  return null;
}

export function NotificationsPage() {
  const { notifications, unreadCount, loading, error, markRead } = useNotifications();
  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-3xl">Notifications</h1>
        <button disabled={!unreadCount} onClick={() => markRead()} className="text-sm underline disabled:opacity-40">Mark all read</button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="mt-8 space-y-3">
        {notifications.map(n => {
          const to = destination(n);
          return (
            <article key={n._id} className={`rounded-lg border p-4 ${n.read ? 'border-ink/10 bg-white' : 'border-gold/30 bg-gold/5'}`}>
              <div className="flex justify-between gap-3">
                <h2 className="font-medium">{n.title}</h2>
                {!n.read && <button className="text-sm underline" onClick={() => markRead(n._id)}>Mark read</button>}
              </div>
              <p className="mt-1 text-sm text-muted">{n.message}</p>
              <div className="mt-3 flex justify-between text-xs">
                <span>{formatDateTime(n.createdAt)}</span>
                {to && <Link to={to} onClick={() => !n.read && markRead(n._id)} className="underline">
                  {to === '/orders' ? 'View orders' : n.payload?.auctionId ? 'View auction' : 'Open dashboard'}
                </Link>}
              </div>
            </article>
          );
        })}
        {loading && <p>Loading notifications…</p>}
        {!loading && !error && !notifications.length && <p className="text-center text-muted py-12">No notifications.</p>}
      </div>
    </div>
  );
}
