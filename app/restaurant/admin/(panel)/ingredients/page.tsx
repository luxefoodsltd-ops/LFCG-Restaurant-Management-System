"use client";

import { useMemo } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { formatCurrency, formatNumber } from "@/lib/format";

type Ingredient = {
  id: string;
  name: string;
  unit: string;
  qty: number;
  reorderLevel: number;
  costPerUnit: number;
  supplier: string;
};

type IngredientRow = {
  id: string;
  name: string;
  unit: string;
  quantity: number | string;
  reorder_level: number | string;
  cost_per_unit: number | string;
  supplier_id: string | null;
};

type SupplierRow = { id: string; name: string };

const columns: Column<Ingredient>[] = [
  {
    key: "name",
    header: "Ingredient",
    render: (row) => (
      <span className="font-medium text-foreground">{row.name}</span>
    ),
  },
  { key: "unit", header: "Unit", render: (row) => row.unit },
  {
    key: "qty",
    header: "Current qty",
    className: "text-right",
    render: (row) => (
      <span
        className={
          row.qty <= row.reorderLevel
            ? "font-medium text-danger"
            : "font-medium text-foreground"
        }
      >
        {formatNumber(row.qty)}
      </span>
    ),
  },
  {
    key: "cost",
    header: "Cost / unit",
    className: "text-right",
    render: (row) => formatCurrency(row.costPerUnit),
  },
  {
    key: "supplier",
    header: "Supplier",
    render: (row) =>
      row.supplier === "Unassigned" ? (
        <Badge tone="neutral">Unassigned</Badge>
      ) : (
        row.supplier
      ),
  },
];

const UNASSIGNED = "Unassigned";

export default function IngredientsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<IngredientRow>(
    "ingredients",
    { restaurantId, businessId: activeBusinessId, orderBy: { column: "name" } },
  );
  const { rows: supplierRows } = useSupabaseTable<SupplierRow>("suppliers", {
    restaurantId,
    businessId: activeBusinessId,
    select: "id, name",
  });

  const supplierOptions = useMemo(
    () => [UNASSIGNED, ...supplierRows.map((row) => row.name)],
    [supplierRows],
  );

  const ingredients = useMemo<Ingredient[]>(() => {
    const names = new Map(supplierRows.map((row) => [row.id, row.name]));
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      unit: row.unit,
      qty: typeof row.quantity === "string" ? Number(row.quantity) : row.quantity,
      reorderLevel:
        typeof row.reorder_level === "string"
          ? Number(row.reorder_level)
          : row.reorder_level,
      costPerUnit:
        typeof row.cost_per_unit === "string"
          ? Number(row.cost_per_unit)
          : row.cost_per_unit,
      supplier: (row.supplier_id ? names.get(row.supplier_id) : null) ?? UNASSIGNED,
    }));
  }, [rows, supplierRows]);

  const fields: CrudField<Ingredient>[] = [
    {
      key: "name",
      label: "Ingredient name",
      span: 2,
      placeholder: "e.g. Rice (Local)",
    },
    { key: "unit", label: "Unit", placeholder: "e.g. kg" },
    { key: "qty", label: "Current qty", type: "number", step: "0.01" },
    { key: "reorderLevel", label: "Reorder level", type: "number", step: "0.01" },
    {
      key: "costPerUnit",
      label: "Cost / unit (SLE)",
      type: "number",
      step: "0.01",
    },
    {
      key: "supplier",
      label: "Supplier",
      type: "select",
      options: supplierOptions,
    },
  ];

  function toFields(payload: Record<string, unknown>) {
    const supplierName = String(payload.supplier ?? "");
    const supplier = supplierRows.find((row) => row.name === supplierName);
    return {
      name: String(payload.name ?? ""),
      unit: String(payload.unit ?? "kg") || "kg",
      quantity: Number(payload.qty) || 0,
      reorder_level: Number(payload.reorderLevel) || 0,
      cost_per_unit: Number(payload.costPerUnit) || 0,
      supplier_id: supplier?.id ?? null,
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ingredients"
        description="Master list of all ingredients used across Luxe Foods Limited recipes."
      />

      <CrudTable
        initialRows={[]}
        rows={ingredients}
        columns={columns}
        fields={fields}
        searchKeys={["name", "unit", "supplier"]}
        searchPlaceholder="Search ingredients…"
        addLabel="Add ingredient"
        itemName="ingredient"
        idPrefix="ING"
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
