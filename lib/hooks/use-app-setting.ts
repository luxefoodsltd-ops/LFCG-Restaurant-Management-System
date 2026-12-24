"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useActiveBusiness } from "@/components/providers/business-provider";

type SaveResult = { error: string | null };

/**
 * Loads and persists a single JSON settings object from the `app_settings`
 * table, scoped to the restaurant AND the currently active business so each
 * business unit keeps its own configuration (charges, branding, loyalty,
 * serving, signage, ...). Callers pass the default value; any stored value is
 * merged over the top so newly added fields keep working.
 */
export function useAppSetting<T extends Record<string, unknown>>(
  key: string,
  restaurantId: string | null,
  defaults: T,
) {
  const supabase = useMemo(() => createClient(), []);
  const { activeBusinessId } = useActiveBusiness();
  const businessId = activeBusinessId;
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;

  const [value, setValue] = useState<T>(defaults);
  const [loading, setLoading] = useState(Boolean(restaurantId));
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!restaurantId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    let query = supabase
      .from("app_settings")
      .select("value")
      .eq("restaurant_id", restaurantId)
      .eq("key", key);
    query = businessId
      ? query.eq("business_id", businessId)
      : query.is("business_id", null);
    const { data } = await query.maybeSingle();
    const stored = (data as { value?: Partial<T> } | null)?.value;
    setValue(stored ? { ...defaultsRef.current, ...stored } : defaultsRef.current);
    setLoading(false);
  }, [supabase, restaurantId, businessId, key]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = useCallback(
    async (next: T): Promise<SaveResult> => {
      if (!restaurantId) return { error: "No restaurant context." };
      setSaving(true);
      const now = new Date().toISOString();

      // Update first (keyed by restaurant + business + key) so a missing unique
      // row for a NULL business never duplicates the setting.
      const scoped = supabase
        .from("app_settings")
        .update({ value: next, updated_at: now })
        .eq("restaurant_id", restaurantId)
        .eq("key", key);
      const scopedUpdate = businessId
        ? scoped.eq("business_id", businessId)
        : scoped.is("business_id", null);
      const { data: updated, error: updateError } = await scopedUpdate.select("id");
      if (updateError) {
        setSaving(false);
        return { error: updateError.message };
      }

      if (!updated || updated.length === 0) {
        const { error: insertError } = await supabase.from("app_settings").insert({
          restaurant_id: restaurantId,
          business_id: businessId ?? null,
          key,
          value: next,
          updated_at: now,
        });
        if (insertError) {
          setSaving(false);
          return { error: insertError.message };
        }
      }

      setSaving(false);
      setValue(next);
      return { error: null };
    },
    [supabase, restaurantId, businessId, key],
  );

  const update = useCallback((patch: Partial<T>) => {
    setValue((prev) => ({ ...prev, ...patch }));
  }, []);

  return { value, setValue, update, loading, saving, save };
}
