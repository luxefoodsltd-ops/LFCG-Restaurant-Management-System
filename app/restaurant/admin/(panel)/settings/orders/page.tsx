"use client";

import { useEffect, useRef } from "react";
import { ClipboardList } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { Field, Input, Select } from "@/components/ui/input";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";

type OrderSettings = {
  dineIn: string;
  takeaway: string;
  delivery: string;
  reservations: string;
  autoAccept: string;
  prepTime: string;
  orderPrefix: string;
  minOrderValue: number;
};

const DEFAULTS: OrderSettings = {
  dineIn: "enabled",
  takeaway: "enabled",
  delivery: "enabled",
  reservations: "disabled",
  autoAccept: "enabled",
  prepTime: "20",
  orderPrefix: "BRG-",
  minOrderValue: 50,
};

export default function OrderSettingsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, setValue, update, loading, saving, save } =
    useAppSetting<OrderSettings>("orders", restaurantId, DEFAULTS);

  const baseline = useRef<OrderSettings | null>(null);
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
    toast("Order settings saved.");
  }

  return (
    <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
      <PageHeader
        title="Order Settings"
        description="Control how orders are captured, accepted and numbered."
      />

      <Card>
        <CardHeader>
          <CardTitle>Order types</CardTitle>
          <ClipboardList className="h-4 w-4 text-muted" />
        </CardHeader>
        <CardBody className="grid gap-5 sm:grid-cols-2">
          <Field label="Dine-in" hint="Orders placed at a table.">
            <Select
              value={value.dineIn}
              onChange={(event) => update({ dineIn: event.target.value })}
            >
              <option value="enabled">Enabled</option>
              <option value="disabled">Disabled</option>
            </Select>
          </Field>
          <Field label="Takeaway" hint="Collection from the counter.">
            <Select
              value={value.takeaway}
              onChange={(event) => update({ takeaway: event.target.value })}
            >
              <option value="enabled">Enabled</option>
              <option value="disabled">Disabled</option>
            </Select>
          </Field>
          <Field label="Delivery" hint="Orders dispatched to a customer address.">
            <Select
              value={value.delivery}
              onChange={(event) => update({ delivery: event.target.value })}
            >
              <option value="enabled">Enabled</option>
              <option value="disabled">Disabled</option>
            </Select>
          </Field>
          <Field label="Table reservations">
            <Select
              value={value.reservations}
              onChange={(event) => update({ reservations: event.target.value })}
            >
              <option value="enabled">Enabled</option>
              <option value="disabled">Disabled</option>
            </Select>
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Processing</CardTitle>
        </CardHeader>
        <CardBody className="grid gap-5 sm:grid-cols-2">
          <Field
            label="Auto-accept new orders"
            hint="Skip manual confirmation for incoming orders."
          >
            <Select
              value={value.autoAccept}
              onChange={(event) => update({ autoAccept: event.target.value })}
            >
              <option value="enabled">Enabled</option>
              <option value="disabled">Disabled</option>
            </Select>
          </Field>
          <Field label="Default preparation time" hint="Used to estimate ready time.">
            <Select
              value={value.prepTime}
              onChange={(event) => update({ prepTime: event.target.value })}
            >
              <option value="10">10 minutes</option>
              <option value="15">15 minutes</option>
              <option value="20">20 minutes</option>
              <option value="30">30 minutes</option>
              <option value="45">45 minutes</option>
            </Select>
          </Field>
          <Field label="Order number prefix" hint="Prepended to every order reference.">
            <Input
              value={value.orderPrefix}
              onChange={(event) => update({ orderPrefix: event.target.value })}
              placeholder="e.g. BRG-"
            />
          </Field>
          <Field label="Minimum order value" hint="Applies to delivery orders only.">
            <Input
              type="number"
              value={value.minOrderValue}
              onChange={(event) => update({ minOrderValue: Number(event.target.value) })}
              placeholder="0.00"
            />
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
