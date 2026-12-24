"use client";

import { useMemo } from "react";
import { SlidersHorizontal, TrendingUp, TrendingDown, ClipboardList } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { formatDate, formatNumber } from "@/lib/format";

type Adjustment = {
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

const TX_TYPE = "adjustment";

const reasonOptions = [
  "Stock count correction",
  "Recording error",
  "Spoilage",
  "Spillage",
  "Unaccounted loss",
];

function num(value: number | string | null | undefined) {
  const parsed = typeof value === "string" ? Number(value) : value ?? 0;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
}

const columns: Column<Adjustment>[] = [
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
    header: "Adjustment",
    className: "text-right",
    render: (row) =>
      row.quantity > 0 ? (
        <span className="font-medium text-emerald-600">
          +{formatNumber(row.quantity)} {row.unit}
        </span>
      ) : (
        <span className="font-medium text-danger">
          {formatNumber(row.quantity)} {row.unit}
        </span>
      ),
  },
  { key: "reason", header: "Reason", render: (row) => row.reason || "—" },
];

export default function StockAdjustmentsPage() {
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

  const adjustments = useMemo<Adjustment[]>(() => {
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

  const increases = adjustments.filter((row) => row.quantity > 0).length;
  const decreases = adjustments.filter((row) => row.quantity < 0).length;
  const stockCounts = adjustments.filter(
    (row) => row.reason === "Stock count correction",
  ).length;

  const fields: CrudField<Adjustment>[] = [
    {
      key: "ingredient",
      label: "Ingredient",
      type: "select",
      span: 2,
      options: ingredientNames,
    },
    {
      key: "quantity",
      label: "Adjustment qty",
      type: "number",
      step: "0.01",
      hint: "Use a negative value for reductions",
    },
    { key: "reason", label: "Reason", type: "select", options: reasonOptions },
  ];

  function resolveIngredient(name: string) {
    return ingredientRows.find((row) => row.name === name) ?? null;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Adjustments"
        description="Manual corrections made to ingredient quantities after counts and audits."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Adjustments"
          value={formatNumber(adjustments.length)}
          hint="All records"
          icon={SlidersHorizontal}
        />
        <StatCard
          label="Increases"
          value={formatNumber(increases)}
          hint="Positive corrections"
          icon={TrendingUp}
          tone="primary"
        />
        <StatCard
          label="Decreases"
          value={formatNumber(decreases)}
          hint="Losses & corrections"
          icon={TrendingDown}
          tone="warning"
        />
        <StatCard
          label="Stock Counts"
          value={formatNumber(stockCounts)}
          hint="Scheduled audits"
          icon={ClipboardList}
          tone="info"
        />
      </div>

      <CrudTable
        initialRows={[]}
        rows={adjustments}
        columns={columns}
        fields={fields}
        searchKeys={["ingredient", "reason"]}
        searchPlaceholder="Search adjustments..."
        filter={{ key: "reason", label: "All reasons", options: reasonOptions }}
        addLabel="Add adjustment"
        itemName="adjustment"
        idPrefix="A"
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
