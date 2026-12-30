"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
  Package,
  ShoppingBag,
  TrendingUp,
  Users,
  Plus,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SalesChart } from "@/components/charts/sales-chart";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { useOrders, type OrderStatus } from "@/components/providers/orders-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useRestaurantOrders } from "@/lib/hooks/use-restaurant-orders";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { formatCurrency, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type CategoryRow = { id: string; name: string };
type MenuItemRow = { id: string; category_id: string | null };

type CategorySalesRow = { category: string; qty: number; revenue: number };

const UNCATEGORISED = "Uncategorised";

// A warm, high-contrast palette so slices stay distinguishable in the pie.
const CATEGORY_COLORS = [
  "#16a34a",
  "#0ea5e9",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#14b8a6",
  "#ec4899",
  "#f97316",
  "#6366f1",
  "#84cc16",
];

const statusTone: Record<
  OrderStatus,
  "warning" | "success" | "info" | "danger" | "neutral"
> = {
  new: "warning",
  preparing: "warning",
  ready: "info",
  served: "info",
  completed: "success",
  cancelled: "danger",
};

function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function toDateKey(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function DashboardPage() {
  const router = useRouter();
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusiness, activeBusinessId, canSwitch } = useActiveBusiness();
  const [scope, setScope] = useState<"business" | "all">("business");
  // Scoped users (locked to one business) never see the cross-business roll-up.
  const activeScope = canSwitch ? scope : "business";
  const { orders: businessOrders, loading: businessLoading } = useOrders();
  const { orders: allOrders, loading: allLoading } = useRestaurantOrders(
    canSwitch && activeScope === "all",
  );
  const orders = activeScope === "all" ? allOrders : businessOrders;
  const loading = activeScope === "all" ? allLoading : businessLoading;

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

  const summary = useMemo(() => {
    const today = new Date().toDateString();
    // "Today" is strictly the current calendar date: when no order was placed
    // today the counts are zero rather than falling back to older orders.
    const todays = orders.filter(
      (order) => new Date(order.createdAt).toDateString() === today,
    );
    // Sales are recognised once an order is completed, but attributed to the day
    // the order was received: an order taken today and completed tomorrow still
    // counts toward today. Zero when nothing received today is completed.
    const completedToday = orders.filter(
      (order) =>
        order.status === "completed" &&
        new Date(order.createdAt).toDateString() === today,
    );
    const revenue = completedToday.reduce((sum, order) => sum + order.total, 0);
    // Delivery bowl charges collected on today's completed orders. Shown even
    // when zero so the figure is explicit rather than hidden.
    const bowls = completedToday.reduce((sum, order) => sum + order.deliveryBowl, 0);
    const bowlCount = completedToday.filter((order) => order.deliveryBowl > 0).length;
    const customers = new Set(
      todays.map((order) => order.customerName ?? order.tableLabel ?? "Walk-in"),
    ).size;
    return {
      revenue,
      count: todays.length,
      avg: completedToday.length > 0 ? revenue / completedToday.length : 0,
      bowls,
      bowlCount,
      customers,
      awaiting: todays.filter(
        (order) => order.status === "new" || order.status === "preparing",
      ).length,
    };
  }, [orders]);

  const salesTrend = useMemo(() => {
    const now = new Date();
    const days: { label: string; start: number; end: number }[] = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const day = new Date(now);
      day.setDate(now.getDate() - offset);
      day.setHours(0, 0, 0, 0);
      const start = day.getTime();
      days.push({
        label: day.toLocaleDateString("en-GB", { weekday: "short" }),
        start,
        end: start + 86_400_000,
      });
    }
    return days.map((day) => ({
      label: day.label,
      sales: orders
        .filter((order) => {
          // Bucket sales by the day the order was received, completed orders only.
          if (order.status !== "completed") return false;
          const time = new Date(order.createdAt).getTime();
          return time >= day.start && time < day.end;
        })
        .reduce((sum, order) => sum + order.total, 0),
    }));
  }, [orders]);

  const topItems = useMemo(() => {
    const tally = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const order of orders) {
      // Only completed orders count as sales.
      if (order.status !== "completed") continue;
      for (const item of order.items) {
        const entry = tally.get(item.name) ?? {
          name: item.name,
          qty: 0,
          revenue: 0,
        };
        entry.qty += item.quantity;
        entry.revenue += item.lineTotal;
        tally.set(item.name, entry);
      }
    }
    return Array.from(tally.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [orders]);

  const recentOrders = useMemo(() => orders.slice(0, 5), [orders]);

  // Today's category breakdown: completed orders received today, grouped by the
  // category each sold menu item belongs to (same attribution rule as reports).
  const categorySales = useMemo<CategorySalesRow[]>(() => {
    const todayKey = toDateKey(new Date().toISOString());
    const buckets = new Map<string, CategorySalesRow>();
    for (const order of orders) {
      if (order.status !== "completed") continue;
      if (toDateKey(order.createdAt) !== todayKey) continue;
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
    return Array.from(buckets.values()).sort((a, b) => b.revenue - a.revenue);
  }, [orders, menuItemCategory, categoryNameById]);

  const categoryTotal = categorySales.reduce((sum, row) => sum + row.revenue, 0);
  const categoryShare = (revenue: number) =>
    categoryTotal > 0 ? (revenue / categoryTotal) * 100 : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={
          activeScope === "all"
            ? "A live snapshot of performance across all business units."
            : `A live snapshot of ${activeBusiness?.name ?? "this business"}'s performance today.`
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
            <Button onClick={() => router.push("/restaurant/admin/pos")}>
              <Plus className="h-4 w-4" />
              New order
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          label="Today's Sales"
          value={formatCurrency(summary.revenue)}
          hint={loading ? "Syncing…" : "Live from orders"}
          icon={Banknote}
        />
        <StatCard
          label="Orders Today"
          value={formatNumber(summary.count)}
          hint={`${summary.awaiting} awaiting kitchen`}
          icon={ShoppingBag}
          tone="info"
        />
        <StatCard
          label="Avg. Order Value"
          value={formatCurrency(summary.avg)}
          hint="Across all channels"
          icon={TrendingUp}
          tone="warning"
        />
        <StatCard
          label="Delivery Bowls"
          value={formatCurrency(summary.bowls)}
          hint={`${summary.bowlCount} ${summary.bowlCount === 1 ? "order" : "orders"} today`}
          icon={Package}
          tone="danger"
        />
        <StatCard
          label="Customers Served"
          value={formatNumber(summary.customers)}
          hint="Unique guests today"
          icon={Users}
          tone="primary"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Sales — last 7 days</CardTitle>
            <Badge tone="primary">Live</Badge>
          </CardHeader>
          <CardBody>
            <SalesChart data={salesTrend} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Top selling items</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            {topItems.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">
                No sales recorded yet.
              </p>
            ) : (
              topItems.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {item.name}
                    </p>
                    <p className="text-xs text-muted">{item.qty} sold</p>
                  </div>
                  <span className="text-sm font-semibold text-foreground">
                    {formatCurrency(item.revenue)}
                  </span>
                </div>
              ))
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Category sales — today</CardTitle>
            <Badge tone="primary">Live</Badge>
          </CardHeader>
          <CardBody className="space-y-4">
            {categorySales.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">
                No completed sales recorded today.
              </p>
            ) : (
              categorySales.map((row, index) => {
                const percent = categoryShare(row.revenue);
                return (
                  <div key={row.category} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex items-center gap-2 truncate font-medium text-foreground">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              CATEGORY_COLORS[index % CATEGORY_COLORS.length],
                          }}
                        />
                        {row.category}
                      </span>
                      <span className="tabular-nums text-muted">
                        {formatCurrency(row.revenue)} · {percent.toFixed(1)}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-border">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${percent}%`,
                          backgroundColor:
                            CATEGORY_COLORS[index % CATEGORY_COLORS.length],
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sales share</CardTitle>
          </CardHeader>
          <CardBody>
            {categorySales.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted">
                No data to chart yet.
              </p>
            ) : (
              <>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={categorySales}
                        dataKey="revenue"
                        nameKey="category"
                        innerRadius={55}
                        outerRadius={85}
                        paddingAngle={2}
                        stroke="none"
                      >
                        {categorySales.map((row, index) => (
                          <Cell
                            key={row.category}
                            fill={CATEGORY_COLORS[index % CATEGORY_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) => formatCurrency(Number(value))}
                        contentStyle={{
                          borderRadius: 12,
                          border: "1px solid #e2e8f0",
                          fontSize: 12,
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-4 space-y-2">
                  {categorySales.map((row, index) => (
                    <div
                      key={row.category}
                      className="flex items-center justify-between gap-3 text-xs"
                    >
                      <span className="flex items-center gap-2 truncate text-muted">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              CATEGORY_COLORS[index % CATEGORY_COLORS.length],
                          }}
                        />
                        {row.category}
                      </span>
                      <span className="tabular-nums font-medium text-foreground">
                        {categoryShare(row.revenue).toFixed(1)}%
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent orders</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted">
                <th className="px-5 py-3 font-medium">Order</th>
                <th className="px-5 py-3 font-medium">Table / Channel</th>
                <th className="px-5 py-3 font-medium">Total</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-sm text-muted">
                    No orders yet. Place one in the POS to see it here live.
                  </td>
                </tr>
              ) : (
                recentOrders.map((order) => (
                  <tr
                    key={order.id}
                    className="border-b border-border last:border-0"
                  >
                    <td className="px-5 py-3 font-medium text-foreground">
                      {order.code}
                    </td>
                    <td className="px-5 py-3 text-muted">
                      {order.tableLabel ?? titleCase(order.channel)}
                    </td>
                    <td className="px-5 py-3 text-foreground">
                      {formatCurrency(order.total)}
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone={statusTone[order.status]}>
                        {titleCase(order.status)}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
