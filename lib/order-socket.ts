'use client';
import { useEffect } from 'react';
import { API_BASE_URL } from './api';
import { AuthScope, getCustomerSession, getSession } from './auth';

declare global {
  interface Window { io?: (url: string, options?: Record<string, unknown>) => Socket; }
}
type Socket = { on: (event: string, callback: (value: unknown) => void) => void; disconnect: () => void };

export function useOrderSocket(onEvent: (event: 'created' | 'updated', value: unknown) => void, scope: AuthScope = 'STAFF', onConnect?: () => void) {
  useEffect(() => {
    const readToken = () => (scope === 'CUSTOMER' ? getCustomerSession() : getSession())?.accessToken;
    const token = readToken();
    if (!token) return;
    let socket: Socket | undefined;
    let cancelled = false;
    const connect = () => {
      if (cancelled || !window.io || readToken() !== token) return;
      const sameOrigin = API_BASE_URL.startsWith('/') && !API_BASE_URL.startsWith('//');
      socket = window.io(sameOrigin ? window.location.origin : API_BASE_URL, {
        auth: { token }, transports: ['websocket', 'polling'],
        ...(sameOrigin && { path: `${API_BASE_URL}/socket.io` }),
      });
      const receive = (event: 'created' | 'updated', value: unknown) => {
        if (cancelled || readToken() !== token) { socket?.disconnect(); return; }
        onEvent(event, value);
      };
      socket.on('connect', () => {
        if (!cancelled && readToken() === token) onConnect?.();
      });
      socket.on('order.created', value => receive('created', value));
      socket.on('courier.updated', value => receive('updated', value));
      socket.on('order.updated', value => receive('updated', value));
    };
    if (window.io) connect();
    else {
      const script = document.createElement('script');
      script.src = `${API_BASE_URL}/socket.io/socket.io.js`;
      script.async = true;
      script.onload = connect;
      document.head.appendChild(script);
    }
    return () => { cancelled = true; socket?.disconnect(); };
  }, [onEvent, scope, onConnect]);
}
