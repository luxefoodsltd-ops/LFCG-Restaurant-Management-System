"use client";

import { useMemo } from "react";
import { ShoppingCart, Clock, CheckCircle2, Banknote } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";

type PurchaseStatus =
  | "Pending"
  | "Approved"
  | "Received"
  | "Partially received"
  | "Cancelled";

type Purchase = {
  id: string;
  reference: string;
  supplier: string;
  date: string;
  total: number;
  status: string;
};

type PurchaseRow = {
  id: string;
  supplier_id: string | null;
  reference: string | null;
  status: string | null;
  total: number | string;
  created_at: string;
};

type SupplierRow = { id: string; name: string };

const NONE = "(None)";

const statusOptions = [
  "Pending",
  "Approved",
  "Received",
  "Partially received",
  "Cancelled",
];

const statusTone: Record<
  PurchaseStatus,
  "success" | "warning" | "info" | "danger" | "neutral"
> = {
  Received: "success",
  Approved: "info",
  "Partially received": "warning",
  Pending: "neutral",
  Cancelled: "danger",
};

function num(value: number | string | null | undefined) {
  const parsed = typeof value === "string" ? Number(value) : value ?? 0;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
}

const columns: Column<Purchase>[] = [
  {
    key: "reference",
    header: "Reference",
    render: (row) => (
      <span className="font-medium text-foreground">{row.reference || "—"}</span>
    ),
  },
  {
    key: "supplier",
    header: "Supplier",
    render: (row) => (row.supplier === NONE ? "—" : row.supplier),
  },
  {
    key: "date",
    header: "Date",
    render: (row) => formatDate(row.date),
  },
  {
    key: "total",
    header: "Total",
    className: "text-right",
    render: (row) => (
      <span className="font-medium text-foreground">{formatCurrency(row.total)}</span>
    ),
  },
  {
    key: "status",
    header: "Status",
    render: (row) => (
      <Badge tone={statusTone[row.status as PurchaseStatus] ?? "neutral"}>
        {row.status || "—"}
      </Badge>
    ),
  },
];

export default function PurchasesPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<PurchaseRow>(
    "purchases",
    {
      restaurantId,
      businessId: activeBusinessId,
      orderBy: { column: "created_at", ascending: false },
    },
  );
  const { rows: supplierRows } = useSupabaseTable<SupplierRow>("suppliers", {
    restaurantId,
    businessId: activeBusinessId,
    select: "id, name",
    orderBy: { column: "name" },
  });

  const supplierOptions = useMemo(
    () => [NONE, ...supplierRows.map((row) => row.name)],
    [supplierRows],
  );

  const purchases = useMemo<Purchase[]>(() => {
    const byId = new Map(supplierRows.map((row) => [row.id, row.name]));
    return rows.map((row) => ({
      id: row.id,
      reference: row.reference ?? "",
      supplier: (row.supplier_id ? byId.get(row.supplier_id) : null) ?? NONE,
      date: row.created_at,
      total: num(row.total),
      status: row.status ?? "",
    }));
  }, [rows, supplierRows]);

  const openPos = purchases.filter(
    (row) => row.status === "Pending" || row.status === "Approved",
  ).length;
  const received = purchases.filter((row) => row.status === "Received").length;
  const outstanding = purchases
    .filter((row) => row.status !== "Received" && row.status !== "Cancelled")
    .reduce((sum, row) => sum + row.total, 0);

  const fields: CrudField<Purchase>[] = [
    {
      key: "reference",
      label: "Reference",
      span: 2,
      placeholder: "e.g. PO-2042",
    },
    {
      key: "supplier",
      label: "Supplier",
      type: "select",
      options: supplierOptions,
    },
    { key: "total", label: "Total (SLE)", type: "number", step: "0.01" },
    { key: "status", label: "Status", type: "select", options: statusOptions },
  ];

  function toFields(payload: Record<string, unknown>) {
    const supplierName = String(payload.supplier ?? "");
    const supplier = supplierRows.find((row) => row.name === supplierName);
    return {
      reference: String(payload.reference ?? ""),
      supplier_id: supplier?.id ?? null,
      total: Number(payload.total) || 0,
      status: String(payload.status ?? "Pending"),
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchases"
        description="Purchase orders raised with local Freetown suppliers."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Open POs"
          value={formatNumber(openPos)}
          hint="Awaiting delivery"
          icon={Clock}
          tone="warning"
        />
        <StatCard
          label="Received"
          value={formatNumber(received)}
          hint="Confirmed into store"
          icon={CheckCircle2}
        />
        <StatCard
          label="Outstanding Value"
          value={formatCurrency(outstanding)}
          hint="Not yet received"
          icon={Banknote}
          tone="info"
        />
        <StatCard
          label="Total Orders"
          value={formatNumber(purchases.length)}
          hint="All records"
          icon={ShoppingCart}
        />
      </div>

      <CrudTable
        initialRows={[]}
        rows={purchases}
        columns={columns}
        fields={fields}
        searchKeys={["reference", "supplier"]}
        searchPlaceholder="Search purchase orders..."
        filter={{ key: "status", label: "All statuses", options: statusOptions }}
        addLabel="New purchase order"
        itemName="purchase order"
        idPrefix="PO"
        onCreate={async (payload) => {
          const { error } = await insert({
            ...toFields(payload),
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
