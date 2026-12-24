"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

type CurrencyContextValue = {
  currency: string;
  setCurrency: (currency: string) => void;
};

const CurrencyContext = createContext<CurrencyContextValue>({
  currency: "SLE",
  setCurrency: () => {},
});

export function CurrencyProvider({
  children,
  initialCurrency = "SLE",
}: {
  children: ReactNode;
  initialCurrency?: string;
}) {
  const [currency, setCurrency] = useState(initialCurrency);

  return (
    <CurrencyContext.Provider value={{ currency, setCurrency }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  return useContext(CurrencyContext);
}
