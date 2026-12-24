"use client";

import { useMemo } from "react";
import { Building2, Phone, Package, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { formatCurrency, formatNumber } from "@/lib/format";

type Supplier = {
  id: string;
  name: string;
  contact: string;
  phone: string;
  itemsSupplied: number;
  balance: number;
  status: "Active" | "On hold";
};

type SupplierRow = {
  id: string;
  name: string;
  contact_name: string | null;
  phone: string | null;
  balance: number | string;
  is_active: boolean;
};

type IngredientRow = { id: string; supplier_id: string | null };

const statusOptions = ["Active", "On hold"];

const columns: Column<Supplier>[] = [
  {
    key: "name",
    header: "Supplier",
    render: (row) => (
      <div>
        <p className="font-medium text-foreground">{row.name}</p>
        <p className="text-xs text-muted">{row.contact}</p>
      </div>
    ),
  },
  {
    key: "phone",
    header: "Phone",
    render: (row) => <span className="font-mono text-foreground">{row.phone || "—"}</span>,
  },
  {
    key: "items",
    header: "Items supplied",
    className: "text-right",
    render: (row) => row.itemsSupplied,
  },
  {
    key: "balance",
    header: "Balance",
    className: "text-right",
    render: (row) => (
      <span className={row.balance > 0 ? "font-medium text-danger" : "text-muted"}>
        {formatCurrency(row.balance)}
      </span>
    ),
  },
  {
    key: "status",
    header: "Status",
    render: (row) => (
      <Badge tone={row.status === "Active" ? "success" : "warning"}>
        {row.status}
      </Badge>
    ),
  },
];

const fields: CrudField<Supplier>[] = [
  { key: "name", label: "Supplier name", span: 2, placeholder: "e.g. Makeni Wholesale Market" },
  { key: "contact", label: "Contact person", placeholder: "e.g. Ibrahim Kamara" },
  { key: "phone", label: "Phone", placeholder: "e.g. +232 76 512 903" },
  { key: "balance", label: "Balance (SLE)", type: "number", step: "0.01" },
  { key: "status", label: "Status", type: "select", options: statusOptions },
];

export default function SuppliersPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<SupplierRow>(
    "suppliers",
    { restaurantId, businessId: activeBusinessId, orderBy: { column: "name" } },
  );
  const { rows: ingredientRows } = useSupabaseTable<IngredientRow>("ingredients", {
    restaurantId,
    businessId: activeBusinessId,
    select: "id, supplier_id",
  });

  const suppliers = useMemo<Supplier[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        contact: row.contact_name ?? "",
        phone: row.phone ?? "",
        itemsSupplied: ingredientRows.filter((item) => item.supplier_id === row.id)
          .length,
        balance:
          typeof row.balance === "string" ? Number(row.balance) : row.balance,
        status: row.is_active ? "Active" : "On hold",
      })),
    [rows, ingredientRows],
  );

  const totalBalance = suppliers.reduce((sum, s) => sum + s.balance, 0);
  const totalItems = suppliers.reduce((sum, s) => sum + s.itemsSupplied, 0);

  function toFields(payload: Record<string, unknown>) {
    return {
      name: String(payload.name ?? ""),
      contact_name: String(payload.contact ?? "") || null,
      phone: String(payload.phone ?? "") || null,
      balance: Number(payload.balance) || 0,
      is_active: payload.status === "Active",
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Suppliers"
        description="Local Freetown vendors supplying ingredients to Luxe Foods Limited."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-primary-light p-2 text-primary">
              <Building2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-medium text-muted">Active suppliers</p>
              <p className="mt-1 text-2xl font-semibold text-foreground">
                {formatNumber(suppliers.filter((s) => s.status === "Active").length)}
              </p>
            </div>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-red-50 p-2 text-danger">
              <Wallet className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-medium text-muted">Outstanding balance</p>
              <p className="mt-1 text-2xl font-semibold text-foreground">
                {formatCurrency(totalBalance)}
              </p>
            </div>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-blue-50 p-2 text-info">
              <Package className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-medium text-muted">Items supplied</p>
              <p className="mt-1 text-2xl font-semibold text-foreground">
                {formatNumber(totalItems)}
              </p>
            </div>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-amber-50 p-2 text-warning">
              <Phone className="h-5 w-5" />
            </span>
            <div>
              <p className="text-xs font-medium text-muted">On hold</p>
              <p className="mt-1 text-2xl font-semibold text-foreground">
                {formatNumber(suppliers.filter((s) => s.status === "On hold").length)}
              </p>
            </div>
          </div>
        </Card>
      </div>

      <CrudTable
        initialRows={[]}
        rows={suppliers}
        columns={columns}
        fields={fields}
        searchKeys={["name", "contact", "phone"]}
        searchPlaceholder="Search suppliers..."
        addLabel="Add supplier"
        itemName="supplier"
        idPrefix="S"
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
