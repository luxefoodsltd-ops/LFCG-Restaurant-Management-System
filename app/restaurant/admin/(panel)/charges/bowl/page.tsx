"use client";

import { useEffect, useMemo, useRef } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle, CardBody } from "@/components/ui/card";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { Button } from "@/components/ui/button";
import { Input, Select, Label, Field } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import {
  DELIVERY_BOWL_DEFAULTS,
  type BowlChannel,
  type DeliveryBowlSettings,
} from "@/lib/delivery-bowl";

type CategoryRow = {
  id: string;
  name: string;
  sort_order: number;
};

const CHANNELS: { key: BowlChannel; name: string; hint: string }[] = [
  { key: "dineIn", name: "Dine-in", hint: "Tables served in-restaurant" },
  { key: "takeaway", name: "Takeaway", hint: "Walk-in pickup orders" },
  { key: "delivery", name: "Delivery", hint: "Orders delivered to the customer" },
];

export default function DeliveryBowlPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const { toast } = useToast();

  const { value, setValue, update, loading, saving, save } =
    useAppSetting<DeliveryBowlSettings>(
      "charge-bowl",
      restaurantId,
      DELIVERY_BOWL_DEFAULTS,
    );

  const { rows: categoryRows } = useSupabaseTable<CategoryRow>("categories", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "sort_order" },
  });

  const baseline = useRef<DeliveryBowlSettings | null>(null);
  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = value;
  }, [loading, value]);

  // Every category that can be selected: the live menu categories plus any that
  // are already configured (so a saved category is never silently dropped).
  const categoryOptions = useMemo(() => {
    const names = new Set<string>();
    for (const row of categoryRows) {
      if (row.name?.trim()) names.add(row.name.trim());
    }
    for (const name of value.categories ?? []) {
      if (name?.trim()) names.add(name.trim());
    }
    return Array.from(names);
  }, [categoryRows, value.categories]);

  const selected = useMemo(
    () => new Set((value.categories ?? []).map((name) => name.trim().toLowerCase())),
    [value.categories],
  );

  function toggleChannel(key: BowlChannel, checked: boolean) {
    update({ channels: { ...value.channels, [key]: checked } });
  }

  function toggleCategory(name: string, checked: boolean) {
    const target = name.trim().toLowerCase();
    const next = (value.categories ?? []).filter(
      (item) => item.trim().toLowerCase() !== target,
    );
    if (checked) next.push(name);
    update({ categories: next });
  }

  async function handleSubmit() {
    const result = await save(value);
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    baseline.current = value;
    toast("Delivery bowl settings saved.");
  }

  return (
    <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
      <PageHeader
        title="Delivery Bowl"
        description="Charge a bowl fee per takeaway unit from selected categories."
      />

      <Card>
        <CardHeader>
          <CardTitle>Delivery bowl settings</CardTitle>
          <Badge tone={value.enabled === "enabled" ? "success" : "warning"}>
            {value.enabled === "enabled" ? "Active" : "Disabled"}
          </Badge>
        </CardHeader>
        <CardBody className="space-y-5">
          <p className="text-sm text-muted">
            When an order includes items from the selected categories, a bowl fee
            is added per unit. Items at or above the threshold use the higher
            amount; cheaper items use the lower amount.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Delivery bowl">
              <Select
                value={value.enabled}
                onChange={(event) => update({ enabled: event.target.value })}
              >
                <option value="enabled">Enabled</option>
                <option value="disabled">Disabled</option>
              </Select>
            </Field>
            <Field
              label="Price threshold"
              hint="Unit price at or above which the higher amount applies (SLE)."
            >
              <Input
                type="number"
                min="0"
                step="1"
                value={value.threshold}
                onChange={(event) =>
                  update({ threshold: Number(event.target.value) })
                }
              />
            </Field>
            <Field label="Amount at or above threshold" hint="Amount per unit in SLE.">
              <Input
                type="number"
                min="0"
                step="1"
                value={value.highAmount}
                onChange={(event) =>
                  update({ highAmount: Number(event.target.value) })
                }
              />
            </Field>
            <Field label="Amount below threshold" hint="Amount per unit in SLE.">
              <Input
                type="number"
                min="0"
                step="1"
                value={value.lowAmount}
                onChange={(event) =>
                  update({ lowAmount: Number(event.target.value) })
                }
              />
            </Field>
          </div>

          <div>
            <Label>Apply to</Label>
            <div className="mt-2 space-y-2">
              {CHANNELS.map((channel) => (
                <label
                  key={channel.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3"
                >
                  <span>
                    <span className="block text-sm font-medium text-foreground">
                      {channel.name}
                    </span>
                    <span className="block text-xs text-muted">
                      {channel.hint}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={value.channels[channel.key]}
                    onChange={(event) =>
                      toggleChannel(channel.key, event.target.checked)
                    }
                    className="h-4 w-4 accent-[#16a34a]"
                  />
                </label>
              ))}
            </div>
          </div>

          <div>
            <Label>Categories</Label>
            <p className="mb-2 text-xs text-muted">
              A bowl is charged for every unit sold from these categories.
            </p>
            {categoryOptions.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
                No categories found. Add menu categories first.
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {categoryOptions.map((name) => (
                  <label
                    key={name}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3"
                  >
                    <span className="text-sm font-medium text-foreground">
                      {name}
                    </span>
                    <input
                      type="checkbox"
                      checked={selected.has(name.trim().toLowerCase())}
                      onChange={(event) =>
                        toggleCategory(name, event.target.checked)
                      }
                      className="h-4 w-4 accent-[#16a34a]"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        </CardBody>
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-4">
          <p className="text-xs text-muted">
            The delivery bowl is shown separately on the cart and receipts.
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              type="button"
              onClick={() => {
                if (baseline.current) setValue(baseline.current);
              }}
            >
              Cancel
            </Button>
            <SaveButton disabled={saving} />
          </div>
        </div>
      </Card>
    </SettingsForm>
  );
}
