"use client";

import { useMemo, useState } from "react";
import { CalendarClock, Database, Download, FileStack, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { useOrders } from "@/components/providers/orders-provider";
import { downloadCsv } from "@/lib/csv";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";

type LegacyRow = {
  id: string;
  reference: string;
  date: string;
  source: string;
  orders: number;
  total: number;
};

function toDateKey(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function LegacySalesPage() {
  const { orders } = useOrders();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [channel, setChannel] = useState("all");

  const channels = useMemo(() => {
    const set = new Set<string>();
    for (const order of orders) if (order.channel) set.add(order.channel);
    return Array.from(set).sort();
  }, [orders]);

  const rows = useMemo<LegacyRow[]>(() => {
    const buckets = new Map<
      string,
      { date: string; orders: number; total: number; channels: Set<string> }
    >();
    for (const order of orders) {
      // Sales are recognised once an order is completed, bucketed by the day the
      // order was received (not the completion day).
      if (order.status !== "completed") continue;
      if (channel !== "all" && order.channel !== channel) continue;
      const key = toDateKey(order.createdAt);
      if (!key) continue;
      if (from && key < from) continue;
      if (to && key > to) continue;
      const bucket =
        buckets.get(key) ?? { date: key, orders: 0, total: 0, channels: new Set<string>() };
      bucket.orders += 1;
      bucket.total += order.total;
      if (order.channel) bucket.channels.add(order.channel);
      buckets.set(key, bucket);
    }
    return Array.from(buckets.values())
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
      .map((bucket) => {
        const list = Array.from(bucket.channels);
        return {
          id: bucket.date,
          reference: `LEG-${bucket.date.replace(/-/g, "")}`,
          date: bucket.date,
          source: list.length === 1 ? list[0] : list.length > 1 ? "Mixed" : "—",
          orders: bucket.orders,
          total: bucket.total,
        };
      });
  }, [orders, from, to, channel]);

  const totalOrders = rows.reduce((sum, row) => sum + row.orders, 0);
  const totalRevenue = rows.reduce((sum, row) => sum + row.total, 0);
  const earliest = rows.length > 0 ? rows[rows.length - 1].date : null;

  const columns: Column<LegacyRow>[] = [
    {
      key: "reference",
      header: "Reference",
      render: (row) => (
        <span className="font-medium text-foreground">{row.reference}</span>
      ),
    },
    {
      key: "date",
      header: "Period ending",
      render: (row) => <span>{formatDate(row.date)}</span>,
    },
    {
      key: "source",
      header: "Channel",
      render: (row) => <span>{row.source}</span>,
    },
    {
      key: "orders",
      header: "Orders",
      className: "text-right",
      render: (row) => <span className="tabular-nums">{formatNumber(row.orders)}</span>,
    },
    {
      key: "total",
      header: "Total",
      className: "text-right",
      render: (row) => <span className="tabular-nums">{formatCurrency(row.total)}</span>,
    },
  ];

  function handleExport() {
    downloadCsv(
      "legacy-sales.csv",
      rows.map((row) => ({
        reference: row.reference,
        date: row.date,
        channel: row.source,
        orders: row.orders,
        total: row.total,
      })),
      ["reference", "date", "channel", "orders", "total"],
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Legacy Sales"
        description="Historical sales aggregated from all recorded orders."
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
            <Field label="Channel">
              <Select
                value={channel}
                onChange={(event) => setChannel(event.target.value)}
              >
                <option value="all">All channels</option>
                {channels.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Historical revenue"
          value={formatCurrency(totalRevenue)}
          hint="Recorded orders"
          icon={Wallet}
        />
        <StatCard
          label="Orders"
          value={formatNumber(totalOrders)}
          hint="Historic order count"
          icon={Database}
          tone="info"
        />
        <StatCard
          label="Periods"
          value={formatNumber(rows.length)}
          hint="Trading days"
          icon={FileStack}
          tone="warning"
        />
        <StatCard
          label="Earliest record"
          value={earliest ? formatDate(earliest) : "—"}
          hint="System cut-over"
          icon={CalendarClock}
          tone="primary"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Historic sales history</CardTitle>
        </CardHeader>
        <DataTable
          columns={columns}
          rows={rows}
          getRowKey={(row) => row.id}
          empty={
            <p className="py-6 text-center text-sm text-muted">
              No historical orders recorded for the selected filters.
            </p>
          }
        />
      </Card>
    </div>
  );
}
