"use client";

import { useMemo } from "react";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import {
  mapOrder,
  ORDER_SELECT,
  type LiveOrder,
  type OrderRow,
} from "@/components/providers/orders-provider";

/**
 * Loads every order in the account across all business units, so dashboards and
 * reports can show an "all businesses" roll-up alongside the active unit. Stays
 * idle unless `enabled` is true to avoid an extra subscription when unused.
 */
export function useRestaurantOrders(enabled: boolean) {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;

  const { rows, loading } = useSupabaseTable<OrderRow>("orders", {
    restaurantId,
    select: ORDER_SELECT,
    orderBy: { column: "created_at", ascending: false },
    enabled: enabled && Boolean(restaurantId),
  });

  const orders = useMemo<LiveOrder[]>(() => rows.map(mapOrder), [rows]);

  return { orders, loading };
}
