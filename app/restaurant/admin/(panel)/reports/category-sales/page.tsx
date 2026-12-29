"use client";

import { useMemo, useState } from "react";
import { Download, Layers, Tag, TrendingUp, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { useOrders } from "@/components/providers/orders-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useRestaurantOrders } from "@/lib/hooks/use-restaurant-orders";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { downloadCsv } from "@/lib/csv";
import { formatCurrency, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type CategoryRow = { id: string; name: string };
type MenuItemRow = { id: string; category_id: string | null };

type CategorySalesRow = {
  category: string;
  qty: number;
  revenue: number;
};

const UNCATEGORISED = "Uncategorised";

function toDateKey(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftDays(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toDateKey(date.toISOString());
}

function presetRange(preset: string): { from: string; to: string } {
  const today = toDateKey(new Date().toISOString());
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday":
      return { from: shiftDays(-1), to: shiftDays(-1) };
    case "last-30":
      return { from: shiftDays(-29), to: today };
    case "this-month": {
      const now = new Date();
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: toDateKey(first.toISOString()), to: today };
    }
    case "last-7":
    default:
      return { from: shiftDays(-6), to: today };
  }
}

export default function CategorySalesReportPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusiness, activeBusinessId, canSwitch } = useActiveBusiness();
  const [scope, setScope] = useState<"business" | "all">("business");
  const activeScope = canSwitch ? scope : "business";

  const { orders: businessOrders } = useOrders();
  const { orders: allOrders } = useRestaurantOrders(canSwitch && activeScope === "all");
  const orders = activeScope === "all" ? allOrders : businessOrders;

  const [preset, setPreset] = useState("last-7");
  const [from, setFrom] = useState(() => presetRange("last-7").from);
  const [to, setTo] = useState(() => presetRange("last-7").to);
  const [search, setSearch] = useState("");

  // Categories + menu items are scoped to the active business, or the whole
  // account when rolling every business up (so every item still maps).
  const categoryScope = activeScope === "all" ? null : activeBusinessId;
  const { rows: categoryRows } = useSupabaseTable<CategoryRow>("categories", {
    restaurantId,
    businessId: categoryScope,
    select: "id, name",
    orderBy: { column: "sort_order" },
  });
  const { rows: menuItemRows } = useSupabaseTable<MenuItemRow>("menu_items", {
    restaurantId,
    businessId: categoryScope,
    select: "id, category_id",
  });

  const categoryNameById = useMemo(
    () => new Map(categoryRows.map((category) => [category.id, category.name])),
    [categoryRows],
  );
  const menuItemCategory = useMemo(
    () => new Map(menuItemRows.map((item) => [item.id, item.category_id])),
    [menuItemRows],
  );

  const rows = useMemo<CategorySalesRow[]>(() => {
    const buckets = new Map<string, CategorySalesRow>();
    for (const order of orders) {
      // Sales are recognised once an order is completed, bucketed by the day the
      // order was received (not the completion day).
      if (order.status !== "completed") continue;
      const key = toDateKey(order.createdAt);
      if (!key || key < from || key > to) continue;
      for (const item of order.items) {
        const categoryId = item.menuItemId
          ? menuItemCategory.get(item.menuItemId) ?? null
          : null;
        const name = categoryId
          ? categoryNameById.get(categoryId) ?? UNCATEGORISED
          : UNCATEGORISED;
        const bucket = buckets.get(name) ?? { category: name, qty: 0, revenue: 0 };
        bucket.qty += item.quantity;
        bucket.revenue += item.lineTotal;
        buckets.set(name, bucket);
      }
    }
    const term = search.trim().toLowerCase();
    return Array.from(buckets.values())
      .filter((row) => (term ? row.category.toLowerCase().includes(term) : true))
      .sort((a, b) => b.revenue - a.revenue);
  }, [orders, from, to, search, menuItemCategory, categoryNameById]);

  const totalQty = rows.reduce((sum, row) => sum + row.qty, 0);
  const totalRevenue = rows.reduce((sum, row) => sum + row.revenue, 0);
  const topCategory = rows[0];
  const share = (revenue: number) =>
    totalRevenue > 0 ? (revenue / totalRevenue) * 100 : 0;

  const columns: Column<CategorySalesRow>[] = [
    {
      key: "category",
      header: "Category",
      render: (row) => (
        <span className="font-medium text-foreground">{row.category}</span>
      ),
    },
    {
      key: "qty",
      header: "Items sold",
      className: "text-right",
      render: (row) => <span className="tabular-nums">{formatNumber(row.qty)}</span>,
    },
    {
      key: "revenue",
      header: "Revenue",
      className: "text-right",
      render: (row) => <span className="tabular-nums">{formatCurrency(row.revenue)}</span>,
    },
    {
      key: "share",
      header: "% of total",
      className: "text-right",
      render: (row) => (
        <span className="tabular-nums font-semibold text-foreground">
          {share(row.revenue).toFixed(1)}%
        </span>
      ),
    },
  ];

  function handleExport() {
    downloadCsv(
      "category-sales-report.csv",
      rows.map((row) => ({
        category: row.category,
        qty: row.qty,
        revenue: row.revenue,
        share: share(row.revenue).toFixed(1),
      })),
      ["category", "qty", "revenue", "share"],
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Category Sales"
        description={
          activeScope === "all"
            ? "Total sales for each menu category across all business units."
            : `Total sales for each menu category at ${activeBusiness?.name ?? "this business"}.`
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canSwitch ? (
              <div className="flex rounded-xl border border-border p-0.5">
                <button
                  type="button"
                  onClick={() => setScope("business")}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    scope === "business"
                      ? "bg-primary text-white"
                      : "text-muted hover:text-foreground",
                  )}
                >
                  {activeBusiness?.name ?? "This business"}
                </button>
                <button
                  type="button"
                  onClick={() => setScope("all")}
                  className={cn(
                    "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    scope === "all"
                      ? "bg-primary text-white"
                      : "text-muted hover:text-foreground",
                  )}
                >
                  All businesses
                </button>
              </div>
            ) : null}
            <Button variant="outline" onClick={handleExport}>
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          </div>
        }
      />

      <Card>
        <CardBody>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="From">
              <Input
                type="date"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </Field>
            <Field label="To">
              <Input
                type="date"
                value={to}
                onChange={(event) => setTo(event.target.value)}
              />
            </Field>
            <Field label="Preset">
              <Select
                value={preset}
                onChange={(event) => {
                  const value = event.target.value;
                  setPreset(value);
                  const range = presetRange(value);
                  setFrom(range.from);
                  setTo(range.to);
                }}
              >
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="last-7">Last 7 days</option>
                <option value="last-30">Last 30 days</option>
                <option value="this-month">This month</option>
              </Select>
            </Field>
            <Field label="Search category">
              <Input
                type="search"
                placeholder="e.g. Drinks"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </Field>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total sales"
          value={formatCurrency(totalRevenue)}
          hint="Selected period"
          icon={Wallet}
        />
        <StatCard
          label="Items sold"
          value={formatNumber(totalQty)}
          hint="Total units"
          icon={Layers}
          tone="info"
        />
        <StatCard
          label="Categories"
          value={formatNumber(rows.length)}
          hint="With sales in period"
          icon={Tag}
          tone="warning"
        />
        <StatCard
          label="Top category"
          value={topCategory ? topCategory.category : "—"}
          hint={
            topCategory
              ? `${formatCurrency(topCategory.revenue)} · ${share(topCategory.revenue).toFixed(1)}%`
              : "No sales yet"
          }
          icon={TrendingUp}
          tone="primary"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Sales by category</CardTitle>
        </CardHeader>
        <DataTable
          columns={columns}
          rows={rows}
          getRowKey={(row) => row.category}
          empty={
            <p className="py-6 text-center text-sm text-muted">
              No sales recorded in the selected period.
            </p>
          }
        />
        <div className="flex items-center justify-end gap-6 border-t border-border px-5 py-3 text-sm">
          <span className="text-muted">{formatNumber(totalQty)} items</span>
          <span className="font-semibold text-foreground">
            Total {formatCurrency(totalRevenue)}
          </span>
        </div>
      </Card>
    </div>
  );
}
