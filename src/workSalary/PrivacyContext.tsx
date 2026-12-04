import React, { createContext, useContext } from 'react';
import { formatMoney } from './calculations';

interface PrivacyContextValue {
  isPrivate: boolean;
  togglePrivacy: () => void;
}

const PrivacyContext = createContext<PrivacyContextValue>({
  isPrivate: false,
  togglePrivacy: () => {},
});

export const PrivacyProvider: React.FC<{
  isPrivate: boolean;
  togglePrivacy: () => void;
  children: React.ReactNode;
}> = ({ isPrivate, togglePrivacy, children }) => {
  return (
    <PrivacyContext.Provider value={{ isPrivate, togglePrivacy }}>
      {children}
    </PrivacyContext.Provider>
  );
};

export function usePrivacy(): PrivacyContextValue {
  return useContext(PrivacyContext);
}

export function useMaskedMoney(): (amount: number, currency: string) => string {
  const { isPrivate } = usePrivacy();
  return (amount: number, currency: string) =>
    isPrivate ? '****' : formatMoney(amount, currency);
}
