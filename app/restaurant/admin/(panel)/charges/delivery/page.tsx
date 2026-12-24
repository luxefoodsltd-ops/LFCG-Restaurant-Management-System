"use client";

import { useEffect, useRef } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle, CardBody } from "@/components/ui/card";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { Button } from "@/components/ui/button";
import { Input, Select, Field } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";
import { formatCurrency } from "@/lib/format";

type Zone = {
  id: string;
  name: string;
  areas: string;
  baseFee: number;
  perKm: number;
  eta: string;
};

type DeliverySettings = {
  enabled: string;
  baseFee: number;
  perKm: number;
  freeThreshold: number;
  zones: Zone[];
};

const DEFAULTS: DeliverySettings = {
  enabled: "enabled",
  baseFee: 15,
  perKm: 4,
  freeThreshold: 500,
  zones: [
    {
      id: "ZONE-1",
      name: "Zone 1 — Central",
      areas: "Aberdeen, Wilberforce, Hill Station",
      baseFee: 15,
      perKm: 4,
      eta: "20–30 min",
    },
    {
      id: "ZONE-2",
      name: "Zone 2 — West",
      areas: "Lumley, Regent, Bathurst",
      baseFee: 20,
      perKm: 5,
      eta: "30–40 min",
    },
  ],
};

const columns: Column<Zone>[] = [
  {
    key: "name",
    header: "Zone",
    render: (row) => (
      <span className="font-medium text-foreground">{row.name}</span>
    ),
  },
  { key: "areas", header: "Areas covered", render: (row) => row.areas },
  {
    key: "baseFee",
    header: "Base fee",
    className: "text-right",
    render: (row) => formatCurrency(row.baseFee),
  },
  {
    key: "perKm",
    header: "Per km",
    className: "text-right",
    render: (row) => formatCurrency(row.perKm),
  },
  {
    key: "eta",
    header: "Estimated delivery",
    render: (row) => <Badge tone="info">{row.eta}</Badge>,
  },
];

const fields: CrudField<Zone>[] = [
  { key: "name", label: "Zone name", span: 2, placeholder: "e.g. Zone 1 — Central" },
  {
    key: "areas",
    label: "Areas covered",
    type: "textarea",
    span: 2,
    placeholder: "e.g. Aberdeen, Wilberforce, Hill Station",
  },
  { key: "baseFee", label: "Base fee (SLE)", type: "number", step: "0.01" },
  { key: "perKm", label: "Per km (SLE)", type: "number", step: "0.01" },
  { key: "eta", label: "Estimated delivery", placeholder: "e.g. 20–30 min" },
];

export default function DeliveryChargesPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, setValue, update, loading, saving, save } =
    useAppSetting<DeliverySettings>("charge-delivery", restaurantId, DEFAULTS);

  const baseline = useRef<DeliverySettings | null>(null);
  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = value;
  }, [loading, value]);

  const zones = value.zones ?? [];

  async function persistZones(nextZones: Zone[]) {
    const result = await save({ ...value, zones: nextZones });
    if (result.error) toast(result.error, "danger");
  }

  async function handleSubmit() {
    const result = await save(value);
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    baseline.current = value;
    toast("Delivery charge settings saved.");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Delivery Charges"
        description="Configure how delivery fees are calculated for pickup and delivery orders."
      />

      <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Delivery charge settings</CardTitle>
            <Badge tone={value.enabled === "enabled" ? "success" : "warning"}>
              {value.enabled === "enabled" ? "Active" : "Disabled"}
            </Badge>
          </CardHeader>
          <CardBody className="space-y-5">
            <p className="text-sm text-muted">
              Enable delivery charging and set the base rates applied to every
              delivery order. Orders above the free-delivery threshold are not
              charged a delivery fee.
            </p>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Delivery charge">
                <Select
                  value={value.enabled}
                  onChange={(event) => update({ enabled: event.target.value })}
                >
                  <option value="enabled">Enabled</option>
                  <option value="disabled">Disabled</option>
                </Select>
              </Field>
              <Field
                label="Base fee (SLE)"
                hint="Flat fee added to every delivery order."
              >
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={value.baseFee}
                  onChange={(event) => update({ baseFee: Number(event.target.value) })}
                />
              </Field>
              <Field
                label="Per-km fee (SLE)"
                hint="Charged for each kilometre beyond the base radius."
              >
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={value.perKm}
                  onChange={(event) => update({ perKm: Number(event.target.value) })}
                />
              </Field>
              <Field
                label="Free delivery threshold (SLE)"
                hint="Orders at or above this value get free delivery."
              >
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={value.freeThreshold}
                  onChange={(event) =>
                    update({ freeThreshold: Number(event.target.value) })
                  }
                />
              </Field>
            </div>
          </CardBody>
          <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-4">
            <p className="text-xs text-muted">
              Applies to all delivery orders across your outlets.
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

      <CrudTable
        initialRows={[]}
        rows={zones}
        columns={columns}
        fields={fields}
        searchKeys={["name", "areas", "id"]}
        searchPlaceholder="Search zones…"
        addLabel="Add zone"
        itemName="zone"
        idPrefix="ZONE"
        onCreate={async (payload) => {
          const zone: Zone = {
            id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
            name: String(payload.name ?? ""),
            areas: String(payload.areas ?? ""),
            baseFee: Number(payload.baseFee) || 0,
            perKm: Number(payload.perKm) || 0,
            eta: String(payload.eta ?? ""),
          };
          await persistZones([...zones, zone]);
        }}
        onUpdate={async (row, payload) => {
          await persistZones(
            zones.map((zone) =>
              zone.id === row.id
                ? {
                    ...zone,
                    name: String(payload.name ?? ""),
                    areas: String(payload.areas ?? ""),
                    baseFee: Number(payload.baseFee) || 0,
                    perKm: Number(payload.perKm) || 0,
                    eta: String(payload.eta ?? ""),
                  }
                : zone,
            ),
          );
        }}
        onDelete={async (row) => {
          await persistZones(zones.filter((zone) => zone.id !== row.id));
        }}
      />
    </div>
  );
}
