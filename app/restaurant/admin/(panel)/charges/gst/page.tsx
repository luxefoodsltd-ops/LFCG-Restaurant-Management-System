"use client";

import { useEffect, useRef } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle, CardBody } from "@/components/ui/card";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { Button } from "@/components/ui/button";
import { Input, Select, Label, Field } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";

type ApplyKey = "food" | "delivery" | "service";

type GstSettings = {
  enabled: string;
  rate: number;
  taxMode: string;
  appliesTo: Record<ApplyKey, boolean>;
};

const DEFAULTS: GstSettings = {
  enabled: "enabled",
  rate: 15,
  taxMode: "exclusive",
  appliesTo: { food: true, delivery: true, service: false },
};

const APPLIES_TO: { key: ApplyKey; name: string; hint: string }[] = [
  { key: "food", name: "Food & beverages", hint: "All menu items sold" },
  { key: "delivery", name: "Delivery fees", hint: "Charges for delivery orders" },
  { key: "service", name: "Service charge", hint: "Charge added to the bill" },
];

export default function GstPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, setValue, update, loading, saving, save } =
    useAppSetting<GstSettings>("charge-gst", restaurantId, DEFAULTS);

  const baseline = useRef<GstSettings | null>(null);
  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = value;
  }, [loading, value]);

  function toggleApply(key: ApplyKey, checked: boolean) {
    update({ appliesTo: { ...value.appliesTo, [key]: checked } });
  }

  async function handleSubmit() {
    const result = await save(value);
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    baseline.current = value;
    toast("GST settings saved.");
  }

  return (
    <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
      <PageHeader
        title="GST"
        description="Configure Goods and Services Tax applied to orders."
      />

      <Card>
        <CardHeader>
          <CardTitle>GST settings</CardTitle>
          <Badge tone={value.enabled === "enabled" ? "success" : "warning"}>
            {value.enabled === "enabled" ? "Active" : "Disabled"}
          </Badge>
        </CardHeader>
        <CardBody className="space-y-5">
          <p className="text-sm text-muted">
            Set the national GST rate for Sierra Leone and choose how tax is
            applied to menu prices. The standard rate is 15%.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="GST">
              <Select
                value={value.enabled}
                onChange={(event) => update({ enabled: event.target.value })}
              >
                <option value="enabled">Enabled</option>
                <option value="disabled">Disabled</option>
              </Select>
            </Field>
            <Field label="GST rate (%)" hint="Standard Sierra Leone rate is 15%.">
              <Input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={value.rate}
                onChange={(event) => update({ rate: Number(event.target.value) })}
              />
            </Field>
            <Field
              label="Tax mode"
              hint="Exclusive: added on top. Inclusive: already in the price."
            >
              <Select
                value={value.taxMode}
                onChange={(event) => update({ taxMode: event.target.value })}
              >
                <option value="exclusive">Exclusive (added to total)</option>
                <option value="inclusive">Inclusive (in menu price)</option>
              </Select>
            </Field>
          </div>
          <div>
            <Label>Applies to</Label>
            <div className="mt-2 space-y-2">
              {APPLIES_TO.map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3"
                >
                  <span>
                    <span className="block text-sm font-medium text-foreground">
                      {item.name}
                    </span>
                    <span className="block text-xs text-muted">
                      {item.hint}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={value.appliesTo[item.key]}
                    onChange={(event) => toggleApply(item.key, event.target.checked)}
                    className="h-4 w-4 accent-[#16a34a]"
                  />
                </label>
              ))}
            </div>
          </div>
        </CardBody>
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-4">
          <p className="text-xs text-muted">
            GST is calculated per line item and shown on all receipts.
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
