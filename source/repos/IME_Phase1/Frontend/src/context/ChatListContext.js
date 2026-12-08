import { createContext } from 'react';

export const ChatListContext = createContext({ conversations: [], loading: true, refresh: () => undefined });
