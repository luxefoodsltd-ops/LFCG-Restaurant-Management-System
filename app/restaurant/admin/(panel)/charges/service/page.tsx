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

type ChannelKey = "dineIn" | "takeaway" | "delivery";

type ServiceSettings = {
  enabled: string;
  chargeType: string;
  value: number;
  channels: Record<ChannelKey, boolean>;
};

const DEFAULTS: ServiceSettings = {
  enabled: "disabled",
  chargeType: "percentage",
  value: 5,
  channels: { dineIn: true, takeaway: false, delivery: true },
};

const CHANNELS: { key: ChannelKey; name: string; hint: string }[] = [
  { key: "dineIn", name: "Dine-in", hint: "Tables served in-restaurant" },
  { key: "takeaway", name: "Takeaway", hint: "Walk-in pickup orders" },
  { key: "delivery", name: "Delivery", hint: "Orders delivered to the customer" },
];

export default function ServiceChargePage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, setValue, update, loading, saving, save } =
    useAppSetting<ServiceSettings>("charge-service", restaurantId, DEFAULTS);

  const baseline = useRef<ServiceSettings | null>(null);
  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = value;
  }, [loading, value]);

  function toggleChannel(key: ChannelKey, checked: boolean) {
    update({ channels: { ...value.channels, [key]: checked } });
  }

  async function handleSubmit() {
    const result = await save(value);
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    baseline.current = value;
    toast("Service charge settings saved.");
  }

  return (
    <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
      <PageHeader
        title="Service Charge"
        description="Apply an optional service charge to orders by channel."
      />

      <Card>
        <CardHeader>
          <CardTitle>Service charge settings</CardTitle>
          <Badge tone={value.enabled === "enabled" ? "success" : "warning"}>
            {value.enabled === "enabled" ? "Active" : "Disabled"}
          </Badge>
        </CardHeader>
        <CardBody className="space-y-5">
          <p className="text-sm text-muted">
            Add a service charge to the bill. It can be a percentage of the
            subtotal or a fixed amount per order.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Service charge">
              <Select
                value={value.enabled}
                onChange={(event) => update({ enabled: event.target.value })}
              >
                <option value="enabled">Enabled</option>
                <option value="disabled">Disabled</option>
              </Select>
            </Field>
            <Field label="Charge type">
              <Select
                value={value.chargeType}
                onChange={(event) => update({ chargeType: event.target.value })}
              >
                <option value="percentage">Percentage of subtotal</option>
                <option value="fixed">Fixed amount per order</option>
              </Select>
            </Field>
            <Field label="Charge value" hint="Enter a percentage (e.g. 5) or amount in SLE.">
              <Input
                type="number"
                min="0"
                step="0.5"
                value={value.value}
                onChange={(event) => update({ value: Number(event.target.value) })}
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
        </CardBody>
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-4">
          <p className="text-xs text-muted">
            Service charge is shown separately on receipts and reports.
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
