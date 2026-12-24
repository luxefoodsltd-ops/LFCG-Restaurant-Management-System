"use client";

import { useMemo } from "react";
import { LineChart, TriangleAlert, ShoppingCart, PackageX } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { downloadCsv } from "@/lib/csv";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format";

type IngredientRow = {
  id: string;
  name: string;
  unit: string;
  quantity: number | string;
  reorder_level: number | string;
};

type TransactionRow = {
  id: string;
  ingredient_id: string;
  type: string;
  quantity: number | string;
  created_at: string;
};

type Forecast = {
  id: string;
  ingredient: string;
  unit: string;
  currentQty: number;
  reorderLevel: number;
  avgDailyUsage: number;
  daysRemaining: number;
  suggestedReorder: number;
};

const windowDays = 7;

function num(value: number | string | null | undefined) {
  const parsed = typeof value === "string" ? Number(value) : value ?? 0;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
}

const columns: Column<Forecast>[] = [
  {
    key: "ingredient",
    header: "Ingredient",
    render: (row) => (
      <span className="font-medium text-foreground">{row.ingredient}</span>
    ),
  },
  {
    key: "current",
    header: "Current qty",
    className: "text-right",
    render: (row) => `${formatNumber(row.currentQty)} ${row.unit}`,
  },
  {
    key: "reorder",
    header: "Reorder level",
    className: "text-right",
    render: (row) => `${formatNumber(row.reorderLevel)} ${row.unit}`,
  },
  {
    key: "usage",
    header: "Avg. daily usage",
    className: "text-right",
    render: (row) =>
      row.avgDailyUsage > 0
        ? `${formatNumber(row.avgDailyUsage)} ${row.unit}`
        : "—",
  },
  {
    key: "days",
    header: "Days remaining",
    className: "text-right",
    render: (row) => (
      <span
        className={cn(
          "font-medium",
          row.daysRemaining <= 3
            ? "text-danger"
            : row.daysRemaining <= 7
              ? "text-warning"
              : "text-foreground",
        )}
      >
        {row.daysRemaining === Infinity ? "—" : `${row.daysRemaining.toFixed(1)} days`}
      </span>
    ),
  },
  {
    key: "suggested",
    header: "Suggested reorder",
    className: "text-right",
    render: (row) =>
      row.suggestedReorder > 0 ? (
        <Badge tone="primary">
          {formatNumber(row.suggestedReorder)} {row.unit}
        </Badge>
      ) : (
        <span className="text-muted">Not needed</span>
      ),
  },
];

export default function InventoryForecastPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const { toast } = useToast();

  const { rows: ingredientRows, update } = useSupabaseTable<IngredientRow>(
    "ingredients",
    {
      restaurantId,
      businessId: activeBusinessId,
      select: "id, name, unit, quantity, reorder_level",
      orderBy: { column: "name" },
    },
  );
  const { rows: txRows } = useSupabaseTable<TransactionRow>(
    "inventory_transactions",
    {
      restaurantId,
      businessId: activeBusinessId,
      select: "id, ingredient_id, type, quantity, created_at",
    },
  );

  const forecast = useMemo<Forecast[]>(() => {
    const cutoff = Date.now() - windowDays * 24 * 60 * 60 * 1000;
    const usage = new Map<string, number>();
    for (const tx of txRows) {
      if (tx.type !== "outgoing" && tx.type !== "waste") continue;
      const at = new Date(tx.created_at).getTime();
      if (!Number.isFinite(at) || at < cutoff) continue;
      usage.set(tx.ingredient_id, (usage.get(tx.ingredient_id) ?? 0) + num(tx.quantity));
    }

    return ingredientRows.map((row) => {
      const currentQty = num(row.quantity);
      const reorderLevel = num(row.reorder_level);
      const avgDailyUsage = (usage.get(row.id) ?? 0) / windowDays;
      const daysRemaining = avgDailyUsage > 0 ? currentQty / avgDailyUsage : Infinity;
      const suggestedReorder =
        currentQty <= reorderLevel
          ? Math.max(Math.round(reorderLevel * 2 - currentQty), 0)
          : 0;
      return {
        id: row.id,
        ingredient: row.name,
        unit: row.unit,
        currentQty,
        reorderLevel,
        avgDailyUsage,
        daysRemaining,
        suggestedReorder,
      };
    });
  }, [ingredientRows, txRows]);

  const atRisk = forecast.filter(
    (row) => row.currentQty <= row.reorderLevel || row.daysRemaining <= 5,
  );
  const outOfStock = forecast.filter((row) => row.currentQty <= 0).length;
  const needsReorder = forecast.filter((row) => row.suggestedReorder > 0).length;

  function exportReorderList() {
    if (atRisk.length === 0) {
      toast("Nothing to reorder right now.", "danger");
      return;
    }
    downloadCsv(
      "reorder-list",
      atRisk.map((row) => ({
        Ingredient: row.ingredient,
        Unit: row.unit,
        "Current qty": row.currentQty,
        "Reorder level": row.reorderLevel,
        "Suggested reorder": row.suggestedReorder,
      })),
    );
    toast("Reorder list exported.");
  }

  async function reorder(row: Forecast) {
    const target = Math.max(
      Math.round(row.reorderLevel * 2),
      row.currentQty + row.reorderLevel,
      1,
    );
    const { error } = await update(row.id, { quantity: target });
    if (error) {
      toast(error, "danger");
      return;
    }
    toast(
      `Reorder placed for ${formatNumber(row.suggestedReorder)} ${row.unit} of ${row.ingredient}.`,
      "info",
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Forecast"
        description="Projected usage based on recent consumption, with reorder suggestions."
        actions={
          <Button variant="outline" onClick={exportReorderList}>
            <ShoppingCart className="h-4 w-4" />
            Create reorder list
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Items Tracked"
          value={formatNumber(forecast.length)}
          hint="Active ingredients"
          icon={LineChart}
        />
        <StatCard
          label="At Risk (≤5 days)"
          value={formatNumber(atRisk.length)}
          hint="Will run out soon"
          icon={TriangleAlert}
          tone="danger"
        />
        <StatCard
          label="Reorder Suggested"
          value={formatNumber(needsReorder)}
          hint="Recommended this week"
          icon={ShoppingCart}
          tone="warning"
        />
        <StatCard
          label="Out of Stock"
          value={formatNumber(outOfStock)}
          hint="Needs immediate restocking"
          icon={PackageX}
          tone="info"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Projected stock runway</CardTitle>
          <Badge tone="warning">{atRisk.length} items at risk</Badge>
        </CardHeader>
        <DataTable
          columns={columns}
          rows={forecast}
          getRowKey={(row) => row.id}
          empty={
            <div className="py-6 text-center text-sm text-muted">
              No ingredients yet. Add ingredients to forecast usage.
            </div>
          }
        />
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Reorder warnings</CardTitle>
        </CardHeader>
        <div className="space-y-3 p-5">
          {atRisk.length === 0 ? (
            <p className="text-sm text-muted">
              All ingredients are within their reorder levels.
            </p>
          ) : (
            atRisk.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50/50 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">{row.ingredient}</p>
                  <p className="text-xs text-muted">
                    {formatNumber(row.currentQty)} {row.unit} left ·{" "}
                    {row.avgDailyUsage > 0
                      ? `${formatNumber(row.avgDailyUsage)} ${row.unit}/day usage`
                      : "no recent usage"}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge tone={row.daysRemaining <= 3 ? "danger" : "warning"}>
                    {row.daysRemaining === Infinity
                      ? "Reorder"
                      : `${row.daysRemaining.toFixed(1)} days left`}
                  </Badge>
                  <Button size="sm" variant="subtle" onClick={() => reorder(row)}>
                    Reorder {formatNumber(row.reorderLevel)} {row.unit}
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
