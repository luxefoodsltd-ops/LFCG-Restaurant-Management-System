"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Download, Package, PackageOpen, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { downloadCsv } from "@/lib/csv";
import { formatCurrency, formatDateTime, formatNumber } from "@/lib/format";

type IngredientRecord = {
  id: string;
  name: string;
  unit: string;
  quantity: number | string | null;
  reorder_level: number | string | null;
  cost_per_unit: number | string | null;
};

type TransactionRecord = {
  id: string;
  ingredient_id: string;
  type: string;
  quantity: number | string | null;
  reason: string | null;
  created_at: string;
};

type StockRow = {
  id: string;
  ingredient: string;
  unit: string;
  onHand: number;
  reorderLevel: number;
  unitCost: number;
  value: number;
  status: "Out" | "Low" | "OK";
};

type MovementRow = {
  id: string;
  date: string;
  ingredient: string;
  type: string;
  quantity: number;
  reason: string;
};

function toNumber(value: number | string | null) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
}

function statusOf(onHand: number, reorderLevel: number): StockRow["status"] {
  if (onHand <= 0) return "Out";
  if (reorderLevel > 0 && onHand <= reorderLevel) return "Low";
  return "OK";
}

const statusTone: Record<StockRow["status"], "success" | "warning" | "danger"> = {
  OK: "success",
  Low: "warning",
  Out: "danger",
};

export default function StockReportPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();

  const { rows: ingredients } = useSupabaseTable<IngredientRecord>("ingredients", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "name" },
  });
  const { rows: movements } = useSupabaseTable<TransactionRecord>(
    "inventory_transactions",
    {
      restaurantId,
      businessId: activeBusinessId,
      orderBy: { column: "created_at", ascending: false },
    },
  );

  const [search, setSearch] = useState("");

  const rows = useMemo<StockRow[]>(() => {
    const term = search.trim().toLowerCase();
    return ingredients
      .filter((item) => (term ? item.name.toLowerCase().includes(term) : true))
      .map((item) => {
        const onHand = toNumber(item.quantity);
        const unitCost = toNumber(item.cost_per_unit);
        const reorderLevel = toNumber(item.reorder_level);
        return {
          id: item.id,
          ingredient: item.name,
          unit: item.unit,
          onHand,
          reorderLevel,
          unitCost,
          value: onHand * unitCost,
          status: statusOf(onHand, reorderLevel),
        };
      });
  }, [ingredients, search]);

  const totalValue = rows.reduce((sum, row) => sum + row.value, 0);
  const lowStockCount = rows.filter((row) => row.status !== "OK").length;
  const outOfStockCount = rows.filter((row) => row.status === "Out").length;

  const ingredientNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of ingredients) map.set(item.id, item.name);
    return map;
  }, [ingredients]);

  const recentMovements = useMemo<MovementRow[]>(
    () =>
      movements.slice(0, 10).map((movement) => ({
        id: movement.id,
        date: movement.created_at,
        ingredient: ingredientNames.get(movement.ingredient_id) ?? "Unknown",
        type: movement.type,
        quantity: toNumber(movement.quantity),
        reason: movement.reason ?? "—",
      })),
    [movements, ingredientNames],
  );

  const columns: Column<StockRow>[] = [
    {
      key: "ingredient",
      header: "Ingredient",
      render: (row) => (
        <span className="font-medium text-foreground">{row.ingredient}</span>
      ),
    },
    {
      key: "onHand",
      header: "On hand",
      className: "text-right",
      render: (row) => (
        <span className="tabular-nums font-semibold text-foreground">
          {formatNumber(row.onHand)} {row.unit}
        </span>
      ),
    },
    {
      key: "reorder",
      header: "Reorder level",
      className: "text-right",
      render: (row) => (
        <span className="tabular-nums">
          {formatNumber(row.reorderLevel)} {row.unit}
        </span>
      ),
    },
    {
      key: "unitCost",
      header: "Unit cost",
      className: "text-right",
      render: (row) => <span className="tabular-nums">{formatCurrency(row.unitCost)}</span>,
    },
    {
      key: "value",
      header: "Stock value",
      className: "text-right",
      render: (row) => <span className="tabular-nums">{formatCurrency(row.value)}</span>,
    },
    {
      key: "status",
      header: "Status",
      className: "text-right",
      render: (row) => <Badge tone={statusTone[row.status]}>{row.status}</Badge>,
    },
  ];

  const movementColumns: Column<MovementRow>[] = [
    {
      key: "date",
      header: "Date",
      render: (row) => <span>{formatDateTime(row.date)}</span>,
    },
    {
      key: "ingredient",
      header: "Ingredient",
      render: (row) => (
        <span className="font-medium text-foreground">{row.ingredient}</span>
      ),
    },
    {
      key: "type",
      header: "Type",
      render: (row) => <Badge tone="neutral">{row.type}</Badge>,
    },
    {
      key: "quantity",
      header: "Qty",
      className: "text-right",
      render: (row) => <span className="tabular-nums">{formatNumber(row.quantity)}</span>,
    },
    {
      key: "reason",
      header: "Reason",
      render: (row) => <span>{row.reason}</span>,
    },
  ];

  function handleExport() {
    downloadCsv(
      "stock-report.csv",
      rows.map((row) => ({
        ingredient: row.ingredient,
        unit: row.unit,
        onHand: row.onHand,
        reorderLevel: row.reorderLevel,
        unitCost: row.unitCost,
        value: row.value,
        status: row.status,
      })),
      ["ingredient", "unit", "onHand", "reorderLevel", "unitCost", "value", "status"],
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Stock Report"
        description="Ingredient stock levels and closing inventory valuation."
        actions={
          <Button variant="outline" onClick={handleExport}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        }
      />

      <Card>
        <CardBody>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Search ingredient">
              <Input
                type="search"
                placeholder="e.g. Rice"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </Field>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Stock value"
          value={formatCurrency(totalValue)}
          hint="At current unit cost"
          icon={Wallet}
        />
        <StatCard
          label="Tracked ingredients"
          value={formatNumber(rows.length)}
          hint="Active SKUs"
          icon={Package}
          tone="info"
        />
        <StatCard
          label="Low stock items"
          value={formatNumber(lowStockCount)}
          hint="At or below reorder level"
          icon={AlertTriangle}
          tone="warning"
        />
        <StatCard
          label="Out of stock"
          value={formatNumber(outOfStockCount)}
          hint="Zero on hand"
          icon={PackageOpen}
          tone="danger"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Stock levels</CardTitle>
        </CardHeader>
        <DataTable
          columns={columns}
          rows={rows}
          getRowKey={(row) => row.id}
          empty={
            <p className="py-6 text-center text-sm text-muted">
              No ingredients tracked yet.
            </p>
          }
        />
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent stock movements</CardTitle>
        </CardHeader>
        <DataTable
          columns={movementColumns}
          rows={recentMovements}
          getRowKey={(row) => row.id}
          empty={
            <p className="py-6 text-center text-sm text-muted">
              No inventory movements recorded.
            </p>
          }
        />
      </Card>
    </div>
  );
}
