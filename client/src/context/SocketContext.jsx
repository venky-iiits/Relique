import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { auctionApi, getAccessToken } from '../api/client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export function SocketProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!isAuthenticated || !getAccessToken()) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setConnected(false);
      return;
    }

    const socket = io(SOCKET_URL, {
      auth: { token: getAccessToken() },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));
    socketRef.current = socket;

    return () => {
      socket.disconnect();
    };
  }, [isAuthenticated]);

  const joinAuction = useCallback((auctionId, handlers = {}) => {
    const socket = socketRef.current;
    if (!socket) return () => {};

    socket.emit('auction:join', { auctionId });
    socket.emit('auction:subscribe_countdown', { auctionId });

    const events = ['auction:state', 'bid:placed', 'bid:rejected', 'bid:accepted', 'auction:countdown', 'auction:ended', 'notification:new'];
    events.forEach((event) => {
      if (handlers[event]) socket.on(event, handlers[event]);
    });

    return () => {
      socket.emit('auction:leave', { auctionId });
      events.forEach((event) => {
        if (handlers[event]) socket.off(event, handlers[event]);
      });
    };
  }, []);

  const placeBid = useCallback(async (auctionId, amount, requestId, proxy) => {
    const socket = socketRef.current;
    const retry = () => auctionApi.placeBid(auctionId, amount, requestId, proxy);
    if (!socket?.connected) return retry();
    let response;
    try {
      response = await socket.timeout(5000).emitWithAck('bid:place', { auctionId, amount, requestId, proxy });
    } catch {
      // The server may have committed before the acknowledgement was lost.
      return retry();
    }
    if (response.ok) return response;
    if (['TOKEN_EXPIRED', 'BID_UNCONFIRMED'].includes(response.code)) return retry();
    throw new Error(response.reason);
  }, []);

  return (
    <SocketContext.Provider value={{ socket: socketRef.current, connected, joinAuction, placeBid }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used within SocketProvider');
  return ctx;
}
