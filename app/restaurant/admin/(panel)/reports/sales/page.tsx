"use client";

import { useMemo, useState } from "react";
import { Banknote, Download, Percent, Receipt, ShoppingBag } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { useOrders } from "@/components/providers/orders-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useRestaurantOrders } from "@/lib/hooks/use-restaurant-orders";
import { downloadCsv } from "@/lib/csv";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

type SalesRow = {
  date: string;
  orders: number;
  gross: number;
  discounts: number;
  bowls: number;
  net: number;
};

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
    case "yesterday": {
      const yesterday = shiftDays(-1);
      return { from: yesterday, to: yesterday };
    }
    case "last-30":
      return { from: shiftDays(-29), to: today };
    case "this-month": {
      const now = new Date();
      const first = new Date(now.getFullYear(), now.getMonth(), 1);
      return { from: toDateKey(first.toISOString()), to: today };
    }
    case "last-7":
      return { from: shiftDays(-6), to: today };
    default:
      return { from: shiftDays(-6), to: today };
  }
}

export default function SalesReportPage() {
  const { activeBusiness, canSwitch } = useActiveBusiness();
  const [scope, setScope] = useState<"business" | "all">("business");
  // Scoped users (locked to one business) never see the cross-business roll-up.
  const activeScope = canSwitch ? scope : "business";
  const { orders: businessOrders } = useOrders();
  const { orders: allOrders } = useRestaurantOrders(canSwitch && activeScope === "all");
  const orders = activeScope === "all" ? allOrders : businessOrders;
  const [preset, setPreset] = useState("last-7");
  const [from, setFrom] = useState(() => presetRange("last-7").from);
  const [to, setTo] = useState(() => presetRange("last-7").to);

  const rows = useMemo<SalesRow[]>(() => {
    const buckets = new Map<string, SalesRow>();
    for (const order of orders) {
      // Sales are recognised when an order is completed, attributed to the day it
      // was received (an order taken today and completed tomorrow counts today).
      if (order.status !== "completed") continue;
      const key = toDateKey(order.createdAt);
      if (!key || key < from || key > to) continue;
      const bucket =
        buckets.get(key) ??
        { date: key, orders: 0, gross: 0, discounts: 0, bowls: 0, net: 0 };
      bucket.orders += 1;
      bucket.gross += order.subtotal;
      bucket.discounts += order.discount;
      bucket.bowls += order.deliveryBowl;
      bucket.net += order.total;
      buckets.set(key, bucket);
    }
    return Array.from(buckets.values()).sort((a, b) =>
      a.date < b.date ? 1 : a.date > b.date ? -1 : 0,
    );
  }, [orders, from, to]);

  const totalOrders = rows.reduce((sum, row) => sum + row.orders, 0);
  const totalGross = rows.reduce((sum, row) => sum + row.gross, 0);
  const totalDiscounts = rows.reduce((sum, row) => sum + row.discounts, 0);
  const totalBowls = rows.reduce((sum, row) => sum + row.bowls, 0);
  const totalNet = rows.reduce((sum, row) => sum + row.net, 0);
  const avgOrderValue = totalOrders > 0 ? totalNet / totalOrders : 0;
  const discountShare = totalGross > 0 ? (totalDiscounts / totalGross) * 100 : 0;

  const columns: Column<SalesRow>[] = [
    {
      key: "date",
      header: "Date",
      render: (row) => (
        <span className="font-medium text-foreground">{formatDate(row.date)}</span>
      ),
    },
    {
      key: "orders",
      header: "Orders",
      className: "text-right",
      render: (row) => <span className="tabular-nums">{formatNumber(row.orders)}</span>,
    },
    {
      key: "gross",
      header: "Gross sales",
      className: "text-right",
      render: (row) => <span className="tabular-nums">{formatCurrency(row.gross)}</span>,
    },
    {
      key: "discounts",
      header: "Discounts",
      className: "text-right",
      render: (row) => (
        <span className="tabular-nums text-danger">-{formatCurrency(row.discounts)}</span>
      ),
    },
    {
      key: "bowls",
      header: "Delivery bowls",
      className: "text-right",
      render: (row) => (
        <span className="tabular-nums">{formatCurrency(row.bowls)}</span>
      ),
    },
    {
      key: "net",
      header: "Net sales",
      className: "text-right",
      render: (row) => (
        <span className="tabular-nums font-semibold text-foreground">
          {formatCurrency(row.net)}
        </span>
      ),
    },
  ];

  function handleExport() {
    downloadCsv(
      "sales-report.csv",
      rows as unknown as Record<string, unknown>[],
      ["date", "orders", "gross", "discounts", "bowls", "net"],
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Report"
        description={
          activeScope === "all"
            ? "Revenue performance by day across all business units."
            : `Revenue performance by day for ${activeBusiness?.name ?? "this business"}.`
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
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Net sales"
          value={formatCurrency(totalNet)}
          hint="Selected period"
          icon={Banknote}
        />
        <StatCard
          label="Orders"
          value={formatNumber(totalOrders)}
          hint="All channels"
          icon={ShoppingBag}
          tone="info"
        />
        <StatCard
          label="Avg. order value"
          value={formatCurrency(avgOrderValue)}
          hint="Net sales per order"
          icon={Receipt}
          tone="warning"
        />
        <StatCard
          label="Discounts"
          value={formatCurrency(totalDiscounts)}
          hint={`${discountShare.toFixed(1)}% of gross`}
          icon={Percent}
          tone="danger"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Revenue by day</CardTitle>
        </CardHeader>
        <DataTable
          columns={columns}
          rows={rows}
          getRowKey={(row) => row.date}
          empty={
            <p className="py-6 text-center text-sm text-muted">
              No orders recorded in the selected period.
            </p>
          }
        />
        <div className="flex items-center justify-end gap-6 border-t border-border px-5 py-3 text-sm">
          <span className="text-muted">{formatNumber(totalOrders)} orders</span>
          <span className="text-muted">
            Delivery bowls {formatCurrency(totalBowls)}
          </span>
          <span className="font-semibold text-foreground">
            Net {formatCurrency(totalNet)}
          </span>
        </div>
      </Card>
    </div>
  );
}
