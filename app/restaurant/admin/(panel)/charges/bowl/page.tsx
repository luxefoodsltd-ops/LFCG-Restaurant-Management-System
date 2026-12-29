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
import {
  DELIVERY_BOWL_DEFAULTS,
  type BowlChannel,
  type DeliveryBowlSettings,
} from "@/lib/delivery-bowl";

const CHANNELS: { key: BowlChannel; name: string; hint: string }[] = [
  { key: "dineIn", name: "Dine-in", hint: "Tables served in-restaurant" },
  { key: "takeaway", name: "Takeaway", hint: "Walk-in pickup orders" },
  { key: "delivery", name: "Delivery", hint: "Orders delivered to the customer" },
];

export default function DeliveryBowlPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();

  const { value, setValue, update, loading, saving, save } =
    useAppSetting<DeliveryBowlSettings>(
      "charge-bowl",
      restaurantId,
      DELIVERY_BOWL_DEFAULTS,
    );

  const baseline = useRef<DeliveryBowlSettings | null>(null);
  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = value;
  }, [loading, value]);

  function toggleChannel(key: BowlChannel, checked: boolean) {
    update({ channels: { ...value.channels, [key]: checked } });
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
        description="Charge a bowl fee per takeaway unit for the food items you flag."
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
            Turn this on to charge a bowl fee for every flagged item on the
            selected channels. Tick &ldquo;Delivery bowl&rdquo; when adding or
            editing a food item to include it. Items at or above the threshold use
            the higher amount; cheaper items use the lower amount.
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
