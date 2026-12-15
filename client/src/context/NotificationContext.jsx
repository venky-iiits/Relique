import { createContext, useContext, useEffect, useState } from 'react';
import { notificationApi } from '../api/client';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const { user } = useAuth();
  const { socket, connected } = useSocket();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const userId = user?._id;

  useEffect(() => {
    if (!userId) {
      setData(null);
      return;
    }
    let active = true;
    let sequence = 0;
    async function refresh() {
      const current = ++sequence;
      try {
        const next = await notificationApi.getAll();
        if (active && current === sequence) {
          setData({ ...next, userId });
          setError('');
        }
      } catch (err) {
        if (active) setError(err.message);
      }
    }
    refresh();
    socket?.on('notification:new', refresh);
    const timer = setInterval(refresh, connected ? 60000 : 15000);
    return () => {
      active = false;
      socket?.off('notification:new', refresh);
      clearInterval(timer);
    };
  }, [userId, socket, connected, revision]);

  async function markRead(id) {
    try {
      if (id) await notificationApi.markRead(id);
      else await notificationApi.markAllRead();
      setRevision(n => n + 1);
    } catch (err) {
      setError(err.message);
    }
  }

  const current = data?.userId === userId ? data : null;
  return <NotificationContext.Provider value={{
    notifications: current?.notifications ?? [], unreadCount: current?.unreadCount ?? 0,
    loading: !current && !error, error, markRead,
  }}>{children}</NotificationContext.Provider>;
}

export function useNotifications() {
  return useContext(NotificationContext);
}
