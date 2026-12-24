"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createClient } from "@/lib/supabase/client";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import type { Business } from "@/lib/types";

type BusinessRow = {
  id: string;
  name: string;
  type: string;
  address: string | null;
  phone: string | null;
  logo_url: string | null;
  cover_url: string | null;
  opening_hours: string | null;
  slug: string | null;
  is_active: boolean;
};

type BusinessContextValue = {
  businesses: Business[];
  activeBusiness: Business | null;
  /** The active business id, or null while it resolves. */
  activeBusinessId: string | null;
  loading: boolean;
  /** Whether the current user is allowed to switch between businesses. */
  canSwitch: boolean;
  /** True when the user has no business assigned and therefore no access. */
  blocked: boolean;
  setActiveBusiness: (id: string) => void;
  refresh: () => void;
};

const BusinessContext = createContext<BusinessContextValue>({
  businesses: [],
  activeBusiness: null,
  activeBusinessId: null,
  loading: true,
  canSwitch: false,
  blocked: false,
  setActiveBusiness: () => {},
  refresh: () => {},
});

function storageKey(restaurantId: string | null) {
  return `luxe.activeBusiness.${restaurantId ?? "default"}`;
}

export function BusinessProvider({
  children,
  scopedBusinessId = null,
  canSwitch = true,
  blocked = false,
}: {
  children: ReactNode;
  /** When set, the user is locked to this business and cannot switch. */
  scopedBusinessId?: string | null;
  /** Whether the user may switch between businesses (Owner/Admin). */
  canSwitch?: boolean;
  /** Whether the user has no business assigned (no access). */
  blocked?: boolean;
}) {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const supabase = useMemo(() => createClient(), []);

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(restaurantId) && !blocked);

  const load = useCallback(async () => {
    if (!restaurantId || blocked) {
      setBusinesses([]);
      setActiveId(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    let query = supabase
      .from("businesses")
      .select("id, name, type, address, phone, logo_url, cover_url, opening_hours, slug, is_active")
      .eq("restaurant_id", restaurantId);
    query = scopedBusinessId
      ? query.eq("id", scopedBusinessId)
      : query.eq("is_active", true);
    const { data } = await query.order("sort_order").order("created_at");
    const mapped = ((data ?? []) as BusinessRow[]).map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      address: row.address,
      phone: row.phone,
      logoUrl: row.logo_url,
      coverUrl: row.cover_url,
      openingHours: row.opening_hours,
      slug: row.slug,
      isActive: row.is_active,
    }));
    setBusinesses(mapped);

    // Scoped users are always pinned to their assigned business.
    if (scopedBusinessId) {
      setActiveId(mapped[0]?.id ?? null);
      setLoading(false);
      return;
    }

    const stored =
      typeof window !== "undefined"
        ? window.localStorage.getItem(storageKey(restaurantId))
        : null;
    const next =
      (stored && mapped.some((b) => b.id === stored) ? stored : null) ??
      mapped[0]?.id ??
      null;
    setActiveId(next);
    setLoading(false);
  }, [supabase, restaurantId, scopedBusinessId, blocked]);

  useEffect(() => {
    void load();
  }, [load]);

  const setActiveBusiness = useCallback(
    (id: string) => {
      if (!canSwitch || scopedBusinessId) return;
      setActiveId(id);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(storageKey(restaurantId), id);
      }
    },
    [restaurantId, canSwitch, scopedBusinessId],
  );

  const activeBusiness = useMemo(
    () => businesses.find((business) => business.id === activeId) ?? null,
    [businesses, activeId],
  );

  const value = useMemo<BusinessContextValue>(
    () => ({
      businesses,
      activeBusiness,
      activeBusinessId: activeBusiness?.id ?? null,
      loading,
      canSwitch: canSwitch && !scopedBusinessId && !blocked,
      blocked,
      setActiveBusiness,
      refresh: () => void load(),
    }),
    [businesses, activeBusiness, loading, canSwitch, scopedBusinessId, blocked, setActiveBusiness, load],
  );

  return (
    <BusinessContext.Provider value={value}>{children}</BusinessContext.Provider>
  );
}

export function useActiveBusiness() {
  return useContext(BusinessContext);
}
