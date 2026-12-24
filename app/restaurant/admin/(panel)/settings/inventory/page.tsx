"use client";

import { useEffect, useRef } from "react";
import { Boxes } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { Field, Select } from "@/components/ui/input";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";

type InventorySettings = {
  lowStockThreshold: string;
  autoDeduct: string;
  allowNegative: string;
  countFrequency: string;
  weightUnit: string;
  volumeUnit: string;
  countUnit: string;
};

const DEFAULTS: InventorySettings = {
  lowStockThreshold: "20",
  autoDeduct: "enabled",
  allowNegative: "disabled",
  countFrequency: "weekly",
  weightUnit: "kg",
  volumeUnit: "litre",
  countUnit: "piece",
};

export default function InventorySettingsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, setValue, update, loading, saving, save } =
    useAppSetting<InventorySettings>("inventory", restaurantId, DEFAULTS);

  const baseline = useRef<InventorySettings | null>(null);
  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = value;
  }, [loading, value]);

  async function handleSubmit() {
    const result = await save(value);
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    baseline.current = value;
    toast("Inventory settings saved.");
  }

  return (
    <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
      <PageHeader
        title="Inventory Settings"
        description="Configure stock thresholds and default behaviour for ingredients."
      />

      <Card>
        <CardHeader>
          <CardTitle>Stock control</CardTitle>
          <Boxes className="h-4 w-4 text-muted" />
        </CardHeader>
        <CardBody className="grid gap-5 sm:grid-cols-2">
          <Field
            label="Low stock threshold"
            hint="Alert when an ingredient falls below this % of capacity."
          >
            <Select
              value={value.lowStockThreshold}
              onChange={(event) => update({ lowStockThreshold: event.target.value })}
            >
              <option value="10">10%</option>
              <option value="15">15%</option>
              <option value="20">20%</option>
              <option value="25">25%</option>
              <option value="30">30%</option>
            </Select>
          </Field>
          <Field
            label="Auto-deduct ingredients"
            hint="Reduce stock automatically when orders are completed."
          >
            <Select
              value={value.autoDeduct}
              onChange={(event) => update({ autoDeduct: event.target.value })}
            >
              <option value="enabled">Enabled</option>
              <option value="disabled">Disabled</option>
            </Select>
          </Field>
          <Field label="Allow negative stock">
            <Select
              value={value.allowNegative}
              onChange={(event) => update({ allowNegative: event.target.value })}
            >
              <option value="enabled">Enabled</option>
              <option value="disabled">Disabled</option>
            </Select>
          </Field>
          <Field label="Stock count frequency">
            <Select
              value={value.countFrequency}
              onChange={(event) => update({ countFrequency: event.target.value })}
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </Select>
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Unit defaults</CardTitle>
        </CardHeader>
        <CardBody className="grid gap-5 sm:grid-cols-3">
          <Field label="Weight unit">
            <Select
              value={value.weightUnit}
              onChange={(event) => update({ weightUnit: event.target.value })}
            >
              <option value="kg">Kilograms (kg)</option>
              <option value="g">Grams (g)</option>
              <option value="lb">Pounds (lb)</option>
            </Select>
          </Field>
          <Field label="Volume unit">
            <Select
              value={value.volumeUnit}
              onChange={(event) => update({ volumeUnit: event.target.value })}
            >
              <option value="litre">Litres (L)</option>
              <option value="ml">Millilitres (ml)</option>
            </Select>
          </Field>
          <Field label="Count unit">
            <Select
              value={value.countUnit}
              onChange={(event) => update({ countUnit: event.target.value })}
            >
              <option value="piece">Pieces</option>
              <option value="bunch">Bunches</option>
              <option value="pack">Packs</option>
            </Select>
          </Field>
        </CardBody>
        <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-4">
          <Button
            variant="ghost"
            type="button"
            onClick={() => {
              if (baseline.current) setValue(baseline.current);
            }}
          >
            Cancel
          </Button>
          <SaveButton label="Save settings" disabled={saving} />
        </div>
      </Card>
    </SettingsForm>
  );
}
