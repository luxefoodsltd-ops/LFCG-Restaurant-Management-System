"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { PanelUser, Restaurant } from "@/lib/types";

type PanelUserContextValue = {
  user: PanelUser | null;
  restaurant: Restaurant | null;
  /** Effective responsibilities (permission ids) granted to the current user. */
  permissions: string[];
};

const PanelUserContext = createContext<PanelUserContextValue>({
  user: null,
  restaurant: null,
  permissions: [],
});

export function PanelUserProvider({
  children,
  user,
  restaurant,
  permissions = [],
}: {
  children: ReactNode;
  user: PanelUser | null;
  restaurant: Restaurant | null;
  permissions?: string[];
}) {
  return (
    <PanelUserContext.Provider value={{ user, restaurant, permissions }}>
      {children}
    </PanelUserContext.Provider>
  );
}

export function usePanelUser() {
  return useContext(PanelUserContext);
}
