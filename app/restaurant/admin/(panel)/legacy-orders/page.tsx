"use client";

import { Info } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";
import { formatCurrency, formatDate } from "@/lib/format";

type LegacyOrder = {
  id: string;
  reference: string;
  customer: string;
  items: number;
  total: number;
  source: string;
  status: "Completed" | "Void";
  date: string;
};

type LegacyOrdersSettings = {
  orders: LegacyOrder[];
};

const DEFAULTS: LegacyOrdersSettings = { orders: [] };

const statusOptions: LegacyOrder["status"][] = ["Completed", "Void"];

const columns: Column<LegacyOrder>[] = [
  {
    key: "id",
    header: "Legacy ref",
    render: (row) => (
      <div>
        <p className="font-medium text-foreground">{row.reference}</p>
        <p className="text-xs text-muted">{row.id}</p>
      </div>
    ),
  },
  {
    key: "customer",
    header: "Customer",
    render: (row) => <span>{row.customer}</span>,
  },
  {
    key: "items",
    header: "Items",
    render: (row) => <span>{row.items}</span>,
  },
  {
    key: "total",
    header: "Total",
    render: (row) => (
      <span className="font-medium text-foreground">
        {formatCurrency(row.total)}
      </span>
    ),
  },
  {
    key: "source",
    header: "Source",
    render: (row) => <Badge tone="neutral">{row.source}</Badge>,
  },
  {
    key: "status",
    header: "Status",
    render: (row) => (
      <Badge tone={row.status === "Completed" ? "success" : "danger"}>
        {row.status}
      </Badge>
    ),
  },
  {
    key: "date",
    header: "Date",
    render: (row) => <span>{formatDate(row.date)}</span>,
  },
];

const fields: CrudField<LegacyOrder>[] = [
  {
    key: "reference",
    label: "Legacy reference",
    span: 2,
    placeholder: "e.g. POS-44821",
  },
  {
    key: "customer",
    label: "Customer",
    span: 2,
    placeholder: "e.g. Walk-in guest",
  },
  { key: "items", label: "Items", type: "number" },
  { key: "total", label: "Total (SLE)", type: "number", step: "0.01" },
  { key: "source", label: "Source", placeholder: "e.g. Old POS" },
  { key: "status", label: "Status", type: "select", options: statusOptions },
  { key: "date", label: "Date", type: "date" },
];

function toOrder(payload: Record<string, unknown>, id: string): LegacyOrder {
  return {
    id,
    reference: String(payload.reference ?? ""),
    customer: String(payload.customer ?? ""),
    items: Number(payload.items) || 0,
    total: Number(payload.total) || 0,
    source: String(payload.source ?? ""),
    status: payload.status === "Void" ? "Void" : "Completed",
    date: String(payload.date ?? ""),
  };
}

export default function LegacyOrdersPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, save } = useAppSetting<LegacyOrdersSettings>(
    "legacy-orders",
    restaurantId,
    DEFAULTS,
  );

  const orders = value.orders ?? [];

  async function persist(next: LegacyOrder[]) {
    const result = await save({ orders: next });
    if (result.error) toast(result.error, "danger");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Legacy Orders"
        description="Historical orders imported from your previous point-of-sale system."
      />

      <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div className="text-sm text-amber-800">
          <p className="font-medium">Imported from a previous system</p>
          <p className="mt-0.5 text-xs">
            These records were migrated from your old POS and are kept for
            reporting and reconciliation. Add or correct entries as needed.
          </p>
        </div>
      </div>

      <CrudTable
        initialRows={[]}
        rows={orders}
        columns={columns}
        fields={fields}
        searchKeys={["id", "reference", "customer"]}
        searchPlaceholder="Search legacy orders..."
        filter={{ key: "status", label: "All statuses", options: statusOptions }}
        addLabel="Add record"
        itemName="legacy order"
        idPrefix="LG"
        onCreate={async (payload) => {
          const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
          await persist([...orders, toOrder(payload, id)]);
        }}
        onUpdate={async (row, payload) => {
          await persist(
            orders.map((order) =>
              order.id === row.id ? toOrder(payload, row.id) : order,
            ),
          );
        }}
        onDelete={async (row) => {
          await persist(orders.filter((order) => order.id !== row.id));
        }}
        empty={
          <div className="flex flex-col items-center gap-1 py-6 text-center">
            <Info className="h-5 w-5 text-muted" />
            <p className="text-sm font-medium text-foreground">
              No legacy orders found
            </p>
            <p className="text-xs text-muted">
              Try a different search or status.
            </p>
          </div>
        }
      />
    </div>
  );
}
