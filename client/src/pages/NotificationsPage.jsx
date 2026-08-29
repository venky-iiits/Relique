import { useEffect, useState } from 'react';
import { notificationApi } from '../api/client';
import { formatDateTime } from '../utils/formatters';

export function NotificationsPage() {
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    notificationApi.getAll().then((d) => setNotifications(d.notifications)).catch(console.error);
  }, []);

  const markRead = async (id) => {
    await notificationApi.markRead(id);
    setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, read: true } : n)));
  };

  const markAllRead = async () => {
    await notificationApi.markAllRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="flex items-center justify-between">
        <h1 className="font-serif text-3xl">Notifications</h1>
        <button onClick={markAllRead} className="text-sm text-gold hover:underline">Mark all read</button>
      </div>

      <div className="mt-8 space-y-2">
        {notifications.map((n) => (
          <div
            key={n._id}
            onClick={() => !n.read && markRead(n._id)}
            className={`cursor-pointer rounded-lg border p-4 ${n.read ? 'border-ink/10 bg-white' : 'border-gold/30 bg-gold/5'}`}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="font-medium">{n.title}</p>
                <p className="mt-1 text-sm text-muted">{n.message}</p>
              </div>
              {!n.read && <span className="h-2 w-2 rounded-full bg-gold" />}
            </div>
            <p className="mt-2 text-xs text-muted">{formatDateTime(n.createdAt)}</p>
          </div>
        ))}
        {!notifications.length && <p className="text-center text-muted py-12">No notifications.</p>}
      </div>
    </div>
  );
}
