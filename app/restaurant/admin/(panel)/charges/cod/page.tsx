"use client";

import { useEffect, useRef } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle, CardBody } from "@/components/ui/card";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea, Field } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";

type CodSettings = {
  enabled: string;
  maxAmount: number;
  fee: number;
  areas: string;
};

const DEFAULTS: CodSettings = {
  enabled: "enabled",
  maxAmount: 1500,
  fee: 5,
  areas: "Aberdeen, Wilberforce, Lumley, Hill Station, Regent, Kissy, Central Freetown",
};

export default function CodPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, setValue, update, loading, saving, save } =
    useAppSetting<CodSettings>("charge-cod", restaurantId, DEFAULTS);

  const baseline = useRef<CodSettings | null>(null);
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
    toast("Cash on delivery settings saved.");
  }

  return (
    <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
      <PageHeader
        title="Cash on Delivery"
        description="Set the rules for accepting cash payments when orders are delivered."
      />

      <Card>
        <CardHeader>
          <CardTitle>Cash on delivery settings</CardTitle>
          <Badge tone={value.enabled === "enabled" ? "success" : "warning"}>
            {value.enabled === "enabled" ? "Active" : "Disabled"}
          </Badge>
        </CardHeader>
        <CardBody className="space-y-5">
          <p className="text-sm text-muted">
            Allow customers to pay with cash on delivery. You can cap the order
            value and restrict COD to selected delivery areas.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Cash on delivery">
              <Select
                value={value.enabled}
                onChange={(event) => update({ enabled: event.target.value })}
              >
                <option value="enabled">Enabled</option>
                <option value="disabled">Disabled</option>
              </Select>
            </Field>
            <Field
              label="Maximum COD amount (SLE)"
              hint="Orders above this value must be prepaid online."
            >
              <Input
                type="number"
                min="0"
                step="1"
                value={value.maxAmount}
                onChange={(event) =>
                  update({ maxAmount: Number(event.target.value) })
                }
              />
            </Field>
            <Field
              label="COD service fee (SLE)"
              hint="Added to the order total for cash handling."
            >
              <Input
                type="number"
                min="0"
                step="1"
                value={value.fee}
                onChange={(event) => update({ fee: Number(event.target.value) })}
              />
            </Field>
          </div>
          <Field
            label="Allowed areas"
            hint="Comma-separated list of areas where COD is accepted."
          >
            <Textarea
              value={value.areas}
              onChange={(event) => update({ areas: event.target.value })}
              rows={3}
            />
          </Field>
        </CardBody>
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-4">
          <p className="text-xs text-muted">
            Delivery riders must confirm payment on handover.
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
