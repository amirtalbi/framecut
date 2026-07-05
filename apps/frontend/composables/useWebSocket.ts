import { io, Socket } from 'socket.io-client';

export function useWebSocket(token?: string, shareToken?: string): Socket {
  const config = useRuntimeConfig();
  return io(`${config.public.wsUrl}/framecut`, {
    auth: {
      token,
      shareToken,
    },
    transports: ['websocket'],
  });
}