"use client";

import { useMemo } from "react";
import { Boxes, PackageX, TriangleAlert, Layers, Download } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { useToast } from "@/components/providers/toast-provider";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { downloadCsv } from "@/lib/csv";
import { formatCurrency, formatNumber } from "@/lib/format";

type IngredientRow = {
  id: string;
  name: string;
  unit: string;
  quantity: number | string;
  reorder_level: number | string;
  cost_per_unit: number | string;
};

type StockStatus = "In stock" | "Low stock" | "Out of stock";

type StockRow = {
  id: string;
  name: string;
  unit: string;
  qtyOnHand: number;
  reorderLevel: number;
  cost: number;
  status: StockStatus;
};

const statusTone: Record<StockStatus, "success" | "warning" | "danger"> = {
  "In stock": "success",
  "Low stock": "warning",
  "Out of stock": "danger",
};

function num(value: number | string | null | undefined) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
}

function statusFor(qty: number, reorder: number): StockStatus {
  if (qty <= 0) return "Out of stock";
  if (qty <= reorder) return "Low stock";
  return "In stock";
}

export default function InventoryPage() {
  const { toast } = useToast();
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();

  const { rows: ingredients, loading, update } = useSupabaseTable<IngredientRow>(
    "ingredients",
    { restaurantId, businessId: activeBusinessId, orderBy: { column: "name" } },
  );

  const stock = useMemo<StockRow[]>(
    () =>
      ingredients.map((row) => {
        const qtyOnHand = num(row.quantity);
        const reorderLevel = num(row.reorder_level);
        return {
          id: row.id,
          name: row.name,
          unit: row.unit,
          qtyOnHand,
          reorderLevel,
          cost: num(row.cost_per_unit),
          status: statusFor(qtyOnHand, reorderLevel),
        };
      }),
    [ingredients],
  );

  const totalValue = stock.reduce(
    (sum, row) => sum + row.qtyOnHand * row.cost,
    0,
  );
  const lowStock = stock.filter((row) => row.status !== "In stock");

  async function restock(row: StockRow) {
    const target = Math.max(row.reorderLevel * 2, row.qtyOnHand + row.reorderLevel, 1);
    const { error } = await update(row.id, { quantity: target });
    if (error) {
      toast(error, "danger");
      return;
    }
    toast(
      `${row.name} restocked to ${formatNumber(target)} ${row.unit}.`,
      "success",
    );
  }

  function exportCsv() {
    if (stock.length === 0) {
      toast("Nothing to export yet.", "danger");
      return;
    }
    downloadCsv(
      "luxe-foods-stock-report",
      stock.map((row) => ({
        Ingredient: row.name,
        Unit: row.unit,
        "Qty on hand": row.qtyOnHand,
        "Reorder level": row.reorderLevel,
        "Unit cost": row.cost,
        "Stock value": row.qtyOnHand * row.cost,
        Status: row.status,
      })),
    );
    toast("Stock report exported.");
  }

  const columns: Column<StockRow>[] = [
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
      header: "Qty on hand",
      className: "text-right",
      render: (row) => (
        <span className="font-medium text-foreground">
          {formatNumber(row.qtyOnHand)}
        </span>
      ),
    },
    {
      key: "reorder",
      header: "Reorder level",
      className: "text-right",
      render: (row) => formatNumber(row.reorderLevel),
    },
    {
      key: "value",
      header: "Value",
      className: "text-right",
      render: (row) => formatCurrency(row.qtyOnHand * row.cost),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <Badge tone={statusTone[row.status]}>{row.status}</Badge>,
    },
    {
      key: "action",
      header: "",
      className: "text-right",
      render: (row) =>
        row.status === "In stock" ? null : (
          <Button variant="outline" size="sm" onClick={() => restock(row)}>
            Restock
          </Button>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Overview"
        description="Monitor ingredient levels across the Luxe Foods Limited kitchen store."
        actions={
          <Button variant="outline" onClick={exportCsv}>
            Export stock report
            <Download className="h-4 w-4" />
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Stock Value"
          value={formatCurrency(totalValue)}
          hint={`Across ${stock.length} ingredients`}
          icon={Boxes}
        />
        <StatCard
          label="Low Stock Items"
          value={formatNumber(stock.filter((r) => r.status === "Low stock").length)}
          hint="At or below reorder level"
          icon={TriangleAlert}
          tone="warning"
        />
        <StatCard
          label="Out of Stock"
          value={formatNumber(stock.filter((r) => r.status === "Out of stock").length)}
          hint="Needs immediate restocking"
          icon={PackageX}
          tone="danger"
        />
        <StatCard
          label="Total Ingredients"
          value={formatNumber(stock.length)}
          hint={loading ? "Syncing…" : "Tracked items"}
          icon={Layers}
          tone="info"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Low stock alerts</CardTitle>
          <Badge tone="warning">{lowStock.length} items to reorder</Badge>
        </CardHeader>
        <div className="space-y-3 p-5">
          {lowStock.length === 0 ? (
            <p className="text-sm text-muted">
              {loading
                ? "Loading stock levels…"
                : "All ingredients are above their reorder levels."}
            </p>
          ) : (
            lowStock.map((row) => (
              <div
                key={row.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/60 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">{row.name}</p>
                  <p className="text-xs text-muted">
                    {formatNumber(row.qtyOnHand)} {row.unit} on hand · reorder at{" "}
                    {formatNumber(row.reorderLevel)} {row.unit}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge tone={statusTone[row.status]}>{row.status}</Badge>
                  <Button size="sm" variant="subtle" onClick={() => restock(row)}>
                    Reorder
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>All ingredients</CardTitle>
        </CardHeader>
        <DataTable
          columns={columns}
          rows={stock}
          getRowKey={(row) => row.id}
          empty={
            <div className="py-6 text-center text-sm text-muted">
              {loading
                ? "Loading ingredients…"
                : "No ingredients yet. Add ingredients to track stock."}
            </div>
          }
        />
      </Card>
    </div>
  );
}
