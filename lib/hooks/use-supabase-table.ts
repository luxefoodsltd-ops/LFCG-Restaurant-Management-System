"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type RealtimeTableOptions = {
  /** Scope every query + subscription to a single restaurant. */
  restaurantId?: string | null;
  /** Scope every query + subscription to a single business unit. */
  businessId?: string | null;
  /** PostgREST select expression (supports embedded resources). */
  select?: string;
  orderBy?: { column: string; ascending?: boolean };
  /** When false the hook stays idle (e.g. before the restaurant id resolves). */
  enabled?: boolean;
};

export type MutationResult = { error: string | null };

/**
 * Fetches a tenant table and keeps it in sync via Supabase realtime. Any client
 * mutation re-reads the table, and remote changes stream in automatically, so
 * every panel page shows the same live data without a refresh.
 */
export function useSupabaseTable<T extends { id: string }>(
  table: string,
  options: RealtimeTableOptions = {},
) {
  const { restaurantId = null, businessId = null, select = "*", orderBy, enabled = true } =
    options;
  const column = orderBy?.column;
  const ascending = orderBy?.ascending ?? true;
  const supabase = useMemo(() => createClient(), []);

  const [rows, setRows] = useState<T[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!enabled) {
      setRows([]);
      setLoading(false);
      return;
    }
    let query = supabase.from(table).select(select);
    if (restaurantId) query = query.eq("restaurant_id", restaurantId);
    if (businessId) query = query.eq("business_id", businessId);
    if (column) query = query.order(column, { ascending });
    const { data, error: queryError } = await query;
    if (queryError) {
      setError(queryError.message);
      setLoading(false);
      return;
    }
    setRows((data ?? []) as unknown as T[]);
    setError(null);
    setLoading(false);
  }, [supabase, table, select, restaurantId, businessId, column, ascending, enabled]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!enabled) return;
    const scope = businessId ? `business_id=eq.${businessId}` : restaurantId ? `restaurant_id=eq.${restaurantId}` : null;
    const channel = supabase
      .channel(`realtime:${table}:${businessId ?? restaurantId ?? "all"}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          ...(scope ? { filter: scope } : {}),
        },
        () => {
          void load();
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, table, restaurantId, businessId, enabled, load]);

  const insert = useCallback(
    async (payload: Record<string, unknown>): Promise<MutationResult> => {
      const { error: mutationError } = await supabase.from(table).insert(payload);
      if (mutationError) return { error: mutationError.message };
      await load();
      return { error: null };
    },
    [supabase, table, load],
  );

  const update = useCallback(
    async (id: string, payload: Record<string, unknown>): Promise<MutationResult> => {
      const { error: mutationError } = await supabase
        .from(table)
        .update(payload)
        .eq("id", id);
      if (mutationError) return { error: mutationError.message };
      await load();
      return { error: null };
    },
    [supabase, table, load],
  );

  const remove = useCallback(
    async (id: string): Promise<MutationResult> => {
      const { error: mutationError } = await supabase
        .from(table)
        .delete()
        .eq("id", id);
      if (mutationError) return { error: mutationError.message };
      await load();
      return { error: null };
    },
    [supabase, table, load],
  );

  return { rows, setRows, loading, error, insert, update, remove, refresh: load };
}
