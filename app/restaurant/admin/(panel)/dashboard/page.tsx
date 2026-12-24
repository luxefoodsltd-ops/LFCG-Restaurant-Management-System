"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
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
import { useOrders, type OrderStatus } from "@/components/providers/orders-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useRestaurantOrders } from "@/lib/hooks/use-restaurant-orders";
import { formatCurrency, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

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

export default function DashboardPage() {
  const router = useRouter();
  const { activeBusiness, canSwitch } = useActiveBusiness();
  const [scope, setScope] = useState<"business" | "all">("business");
  // Scoped users (locked to one business) never see the cross-business roll-up.
  const activeScope = canSwitch ? scope : "business";
  const { orders: businessOrders, loading: businessLoading } = useOrders();
  const { orders: allOrders, loading: allLoading } = useRestaurantOrders(
    canSwitch && activeScope === "all",
  );
  const orders = activeScope === "all" ? allOrders : businessOrders;
  const loading = activeScope === "all" ? allLoading : businessLoading;

  const summary = useMemo(() => {
    const today = new Date().toDateString();
    // "Today" is strictly the current calendar date: when no order was placed
    // today the counts are zero rather than falling back to older orders.
    const todays = orders.filter(
      (order) => new Date(order.createdAt).toDateString() === today,
    );
    // Sales are recognised only once an order is completed, so revenue counts only
    // orders completed today (by completion date). Zero when none completed today.
    const completedToday = orders.filter(
      (order) =>
        order.status === "completed" &&
        !!order.completedAt &&
        !Number.isNaN(new Date(order.completedAt).getTime()) &&
        new Date(order.completedAt).toDateString() === today,
    );
    const revenue = completedToday.reduce((sum, order) => sum + order.total, 0);
    const customers = new Set(
      todays.map((order) => order.customerName ?? order.tableLabel ?? "Walk-in"),
    ).size;
    return {
      revenue,
      count: todays.length,
      avg: completedToday.length > 0 ? revenue / completedToday.length : 0,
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
          // Bucket sales by completion date for completed orders only.
          if (order.status !== "completed" || !order.completedAt) return false;
          const time = new Date(order.completedAt).getTime();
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

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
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
