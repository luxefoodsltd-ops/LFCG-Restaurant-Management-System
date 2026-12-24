"use client";

import { useMemo } from "react";
import { Trash2, UtensilsCrossed, Banknote, TrendingDown } from "lucide-react";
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

type FoodWaste = {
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

const reasonOptions = [
  "Overproduction",
  "Customer return",
  "Not sold by closing",
  "Dropped / damaged",
];

const reasonTone: Record<string, "warning" | "danger" | "neutral"> = {
  Overproduction: "warning",
  "Customer return": "neutral",
  "Not sold by closing": "warning",
  "Dropped / damaged": "danger",
};

function num(value: number | string | null | undefined) {
  const parsed = typeof value === "string" ? Number(value) : value ?? 0;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
}

function topReason(rows: { reason: string }[]) {
  const counts = new Map<string, number>();
  for (const row of rows) {
    if (!row.reason) continue;
    counts.set(row.reason, (counts.get(row.reason) ?? 0) + 1);
  }
  let best = "—";
  let bestCount = 0;
  for (const [reason, count] of counts) {
    if (count > bestCount) {
      best = reason;
      bestCount = count;
    }
  }
  return { reason: best, count: bestCount };
}

const columns: Column<FoodWaste>[] = [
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

export default function FoodWastePage() {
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

  const waste = useMemo<FoodWaste[]>(() => {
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

  const totalQty = waste.reduce((sum, row) => sum + row.quantity, 0);
  const distinctIngredients = new Set(waste.map((row) => row.ingredient)).size;
  const top = topReason(waste);

  const fields: CrudField<FoodWaste>[] = [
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
        title="Food Waste"
        description="Prepared meals and dishes that were discarded or unsold."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Waste Records"
          value={formatNumber(waste.length)}
          hint="All records"
          icon={Trash2}
          tone="danger"
        />
        <StatCard
          label="Quantity Wasted"
          value={formatNumber(totalQty)}
          hint="Across all ingredients"
          icon={UtensilsCrossed}
          tone="warning"
        />
        <StatCard
          label="Distinct Ingredients"
          value={formatNumber(distinctIngredients)}
          hint="Items affected"
          icon={Banknote}
        />
        <StatCard
          label="Top Reason"
          value={top.reason}
          hint={`${top.count} ${
            top.count === 1 ? "record" : "records"
          }`}
          icon={TrendingDown}
          tone="info"
        />
      </div>

      <CrudTable
        initialRows={[]}
        rows={waste}
        columns={columns}
        fields={fields}
        searchKeys={["ingredient", "reason"]}
        searchPlaceholder="Search waste records..."
        filter={{ key: "reason", label: "All reasons", options: reasonOptions }}
        addLabel="Log waste"
        itemName="waste record"
        idPrefix="FW"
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
