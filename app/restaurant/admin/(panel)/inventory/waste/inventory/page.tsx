"use client";

import { useMemo } from "react";
import { Trash2, PackageX, Banknote, CalendarX } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { formatDate, formatNumber } from "@/lib/format";

type InventoryWaste = {
  id: string;
  date: string;
  ingredient: string;
  quantity: number;
  unit: string;
  reason: string;
};

type IngredientRow = { id: string; name: string; unit: string };

type TransactionRow = {
  id: string;
  ingredient_id: string;
  type: string;
  quantity: number | string;
  reason: string | null;
  created_at: string;
};

const TX_TYPE = "waste";

const reasonOptions = ["Spoiled", "Expired", "Rotten", "Mouldy"];

const reasonTone: Record<string, "danger" | "warning" | "neutral"> = {
  Spoiled: "danger",
  Expired: "warning",
  Rotten: "danger",
  Mouldy: "warning",
};

function num(value: number | string | null | undefined) {
  const parsed = typeof value === "string" ? Number(value) : value ?? 0;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
}

const columns: Column<InventoryWaste>[] = [
  { key: "date", header: "Date", render: (row) => formatDate(row.date) },
  {
    key: "ingredient",
    header: "Ingredient",
    render: (row) => (
      <span className="font-medium text-foreground">{row.ingredient}</span>
    ),
  },
  {
    key: "qty",
    header: "Qty",
    className: "text-right",
    render: (row) => `${formatNumber(row.quantity)} ${row.unit}`,
  },
  {
    key: "reason",
    header: "Reason",
    render: (row) => (
      <Badge tone={reasonTone[row.reason] ?? "neutral"}>{row.reason || "—"}</Badge>
    ),
  },
];

export default function InventoryWastePage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<TransactionRow>(
    "inventory_transactions",
    {
      restaurantId,
      businessId: activeBusinessId,
      orderBy: { column: "created_at", ascending: false },
    },
  );
  const { rows: ingredientRows } = useSupabaseTable<IngredientRow>("ingredients", {
    restaurantId,
    businessId: activeBusinessId,
    select: "id, name, unit",
    orderBy: { column: "name" },
  });

  const ingredientNames = useMemo(
    () => ingredientRows.map((row) => row.name),
    [ingredientRows],
  );

  const waste = useMemo<InventoryWaste[]>(() => {
    const byId = new Map(ingredientRows.map((row) => [row.id, row]));
    return rows
      .filter((row) => row.type === TX_TYPE)
      .map((row) => {
        const ingredient = byId.get(row.ingredient_id);
        return {
          id: row.id,
          date: row.created_at,
          ingredient: ingredient?.name ?? "Unknown ingredient",
          quantity: num(row.quantity),
          unit: ingredient?.unit ?? "",
          reason: row.reason ?? "",
        };
      });
  }, [rows, ingredientRows]);

  const spoilage = waste.filter((row) => row.reason === "Spoiled").length;
  const expired = waste.filter((row) => row.reason === "Expired").length;
  const distinctIngredients = new Set(waste.map((row) => row.ingredient)).size;

  const fields: CrudField<InventoryWaste>[] = [
    {
      key: "ingredient",
      label: "Ingredient",
      type: "select",
      span: 2,
      options: ingredientNames,
    },
    { key: "quantity", label: "Quantity", type: "number", step: "0.01" },
    { key: "reason", label: "Reason", type: "select", options: reasonOptions },
  ];

  function resolveIngredient(name: string) {
    return ingredientRows.find((row) => row.name === name) ?? null;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Waste"
        description="Spoiled or expired ingredients removed from the store."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Spoilage Records"
          value={formatNumber(spoilage)}
          hint="High-risk items"
          icon={PackageX}
          tone="warning"
        />
        <StatCard
          label="Expired Items"
          value={formatNumber(expired)}
          hint="Past shelf life"
          icon={CalendarX}
          tone="info"
        />
        <StatCard
          label="Distinct Ingredients"
          value={formatNumber(distinctIngredients)}
          hint="Items affected"
          icon={Banknote}
          tone="danger"
        />
        <StatCard
          label="Total Records"
          value={formatNumber(waste.length)}
          hint="All waste entries"
          icon={Trash2}
        />
      </div>

      <CrudTable
        initialRows={[]}
        rows={waste}
        columns={columns}
        fields={fields}
        searchKeys={["ingredient", "reason"]}
        searchPlaceholder="Search spoilage records..."
        filter={{ key: "reason", label: "All reasons", options: reasonOptions }}
        addLabel="Log waste"
        itemName="waste record"
        idPrefix="IW"
        onCreate={async (payload) => {
          const ingredient = resolveIngredient(String(payload.ingredient ?? ""));
          if (!ingredient) {
            toast("Choose a valid ingredient.", "danger");
            return;
          }
          const { error } = await insert({
            restaurant_id: restaurantId,
            business_id: activeBusinessId ?? null,
            ingredient_id: ingredient.id,
            type: TX_TYPE,
            quantity: Number(payload.quantity) || 0,
            reason: String(payload.reason ?? "") || null,
          });
          if (error) toast(error, "danger");
        }}
        onUpdate={async (row, payload) => {
          const ingredient = resolveIngredient(String(payload.ingredient ?? ""));
          if (!ingredient) {
            toast("Choose a valid ingredient.", "danger");
            return;
          }
          const { error } = await update(row.id, {
            ingredient_id: ingredient.id,
            quantity: Number(payload.quantity) || 0,
            reason: String(payload.reason ?? "") || null,
          });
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
