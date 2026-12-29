"use client";

import { useMemo, useState } from "react";
import { Download, Layers, ShoppingBag, TrendingUp } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { useOrders } from "@/components/providers/orders-provider";
import { downloadCsv } from "@/lib/csv";
import { formatCurrency, formatNumber } from "@/lib/format";

type ItemRow = {
  item: string;
  qty: number;
  revenue: number;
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

export default function ItemSalesReportPage() {
  const { orders } = useOrders();
  const [from, setFrom] = useState(() => shiftDays(-6));
  const [to, setTo] = useState(() => toDateKey(new Date().toISOString()));
  const [search, setSearch] = useState("");

  const rows = useMemo<ItemRow[]>(() => {
    const buckets = new Map<string, ItemRow>();
    for (const order of orders) {
      // Sales are recognised once an order is completed, bucketed by the day the
      // order was received (not the completion day).
      if (order.status !== "completed") continue;
      const key = toDateKey(order.createdAt);
      if (!key || key < from || key > to) continue;
      for (const item of order.items) {
        const bucket = buckets.get(item.name) ?? { item: item.name, qty: 0, revenue: 0 };
        bucket.qty += item.quantity;
        bucket.revenue += item.lineTotal;
        buckets.set(item.name, bucket);
      }
    }
    const term = search.trim().toLowerCase();
    return Array.from(buckets.values())
      .filter((row) => (term ? row.item.toLowerCase().includes(term) : true))
      .sort((a, b) => b.revenue - a.revenue);
  }, [orders, from, to, search]);

  const totalQty = rows.reduce((sum, row) => sum + row.qty, 0);
  const totalRevenue = rows.reduce((sum, row) => sum + row.revenue, 0);
  const topItem = rows[0];
  const share = (revenue: number) =>
    totalRevenue > 0 ? (revenue / totalRevenue) * 100 : 0;

  const columns: Column<ItemRow>[] = [
    {
      key: "item",
      header: "Item",
      render: (row) => (
        <span className="font-medium text-foreground">{row.item}</span>
      ),
    },
    {
      key: "qty",
      header: "Qty sold",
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
      "item-sales-report.csv",
      rows.map((row) => ({
        item: row.item,
        qty: row.qty,
        revenue: row.revenue,
        share: share(row.revenue).toFixed(1),
      })),
      ["item", "qty", "revenue", "share"],
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Item Sales Report"
        description="Best and worst performing menu items for the selected period."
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
            <Field label="Search item">
              <Input
                type="search"
                placeholder="e.g. Jollof Rice"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </Field>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Items sold"
          value={formatNumber(totalQty)}
          hint="Total units"
          icon={ShoppingBag}
        />
        <StatCard
          label="Item revenue"
          value={formatCurrency(totalRevenue)}
          hint="Across all items"
          icon={TrendingUp}
          tone="info"
        />
        <StatCard
          label="Menu items sold"
          value={formatNumber(rows.length)}
          hint="Distinct items"
          icon={Layers}
          tone="warning"
        />
        <StatCard
          label="Top item"
          value={topItem ? topItem.item : "—"}
          hint={topItem ? `${formatCurrency(topItem.revenue)} revenue` : "No sales yet"}
          icon={TrendingUp}
          tone="primary"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Sales by item</CardTitle>
        </CardHeader>
        <DataTable
          columns={columns}
          rows={rows}
          getRowKey={(row) => row.item}
          empty={
            <p className="py-6 text-center text-sm text-muted">
              No items sold in the selected period.
            </p>
          }
        />
      </Card>
    </div>
  );
}
