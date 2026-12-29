import { createContext, type ReactNode } from 'react';

export const AccountMenu = createContext<{
  actions: ReactNode;
  register: (mounted: boolean) => void;
} | null>(null);
