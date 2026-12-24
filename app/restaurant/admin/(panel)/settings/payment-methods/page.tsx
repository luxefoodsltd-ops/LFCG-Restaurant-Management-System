"use client";

import { useMemo } from "react";
import { Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";

type PaymentMethod = {
  id: string;
  name: string;
  kind: "cash" | "card" | "mobile";
  enabled: boolean;
};

type PaymentMethodRow = {
  id: string;
  name: string;
  kind: string | null;
  is_enabled: boolean;
  sort_order: number;
};

const kindOptions = ["cash", "card", "mobile"];

const kindLabels: Record<PaymentMethod["kind"], string> = {
  cash: "Cash",
  card: "Card",
  mobile: "Mobile money",
};

const columns: Column<PaymentMethod>[] = [
  {
    key: "name",
    header: "Method",
    render: (row) => (
      <span className="flex items-center gap-2 font-medium text-foreground">
        <Wallet className="h-4 w-4 text-muted" />
        {row.name}
      </span>
    ),
  },
  {
    key: "kind",
    header: "Type",
    render: (row) => <Badge tone="info">{kindLabels[row.kind]}</Badge>,
  },
  {
    key: "enabled",
    header: "Status",
    className: "text-right",
    render: (row) => (
      <Badge tone={row.enabled ? "success" : "neutral"}>
        {row.enabled ? "Enabled" : "Disabled"}
      </Badge>
    ),
  },
];

const fields: CrudField<PaymentMethod>[] = [
  { key: "name", label: "Method name", span: 2, placeholder: "e.g. Orange Money" },
  { key: "kind", label: "Type", type: "select", options: kindOptions },
  { key: "enabled", label: "Enabled", type: "checkbox", placeholder: "Accept this method" },
];

export default function PaymentMethodsSettingsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<PaymentMethodRow>(
    "payment_methods",
    { restaurantId, businessId: activeBusinessId, orderBy: { column: "sort_order" } },
  );

  const methods = useMemo<PaymentMethod[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        kind: (kindOptions.includes(row.kind ?? "")
          ? row.kind
          : "cash") as PaymentMethod["kind"],
        enabled: row.is_enabled,
      })),
    [rows],
  );

  function toFields(payload: Record<string, unknown>) {
    return {
      name: String(payload.name ?? ""),
      kind: String(payload.kind ?? "cash"),
      is_enabled: Boolean(payload.enabled),
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment Methods"
        description="Enable the ways customers can pay and configure their details."
      />
      <CrudTable
        initialRows={[]}
        rows={methods}
        columns={columns}
        fields={fields}
        searchKeys={["name", "kind"]}
        searchPlaceholder="Search payment methods..."
        addLabel="Add method"
        itemName="payment method"
        idPrefix="PM"
        onCreate={async (payload) => {
          const { error } = await insert({
            ...toFields(payload),
            sort_order: 0,
            restaurant_id: restaurantId,
            business_id: activeBusinessId ?? null,
          });
          if (error) toast(error, "danger");
        }}
        onUpdate={async (row, payload) => {
          const { error } = await update(row.id, toFields(payload));
          if (error) toast(error, "danger");
        }}
        onDelete={async (row) => {
          const { error } = await remove(row.id);
          if (error) toast(error, "danger");
        }}
      />
    </div>
  );
}
