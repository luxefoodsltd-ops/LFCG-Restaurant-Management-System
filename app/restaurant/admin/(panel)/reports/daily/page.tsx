"use client";

import { useMemo, useState } from "react";
import { Banknote, CreditCard, Download, Landmark, Smartphone, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/ui/data-table";
import { useOrders } from "@/components/providers/orders-provider";
import { downloadCsv } from "@/lib/csv";
import { formatCurrency, formatNumber } from "@/lib/format";
import { PAYMENT_METHODS, paymentMethodLabel } from "@/lib/payments";

type ReconciliationRow = {
  method: string;
  label: string;
  expected: number;
};

function toDateKey(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const methodIcons = {
  cash: Banknote,
  card: CreditCard,
  mobile_money: Smartphone,
};

export default function DailyReportPage() {
  const { orders } = useOrders();
  const [reportDate, setReportDate] = useState(() => toDateKey(new Date().toISOString()));
  const [openingCash, setOpeningCash] = useState("0");
  const [counted, setCounted] = useState<Record<string, string>>({});

  const dayOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          // Sales are recognised once an order is completed, bucketed by the day
          // the order was received (not the completion day).
          order.status === "completed" &&
          toDateKey(order.createdAt) === reportDate,
      ),
    [orders, reportDate],
  );

  const rows = useMemo<ReconciliationRow[]>(() => {
    const totals = new Map<string, number>();
    for (const order of dayOrders) {
      const method = order.paymentType;
      if (!method) continue;
      totals.set(method, (totals.get(method) ?? 0) + order.total);
    }
    const rank = (method: string) => {
      const index = PAYMENT_METHODS.findIndex((item) => item.value === method);
      return index === -1 ? PAYMENT_METHODS.length : index;
    };
    return Array.from(totals.entries())
      .sort((a, b) => rank(a[0]) - rank(b[0]))
      .map(([method, expected]) => ({
        method,
        label: paymentMethodLabel(method),
        expected,
      }));
  }, [dayOrders]);

  function countedValue(method: string, expected: number) {
    const raw = counted[method];
    if (raw === undefined || raw === "") return expected;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : expected;
  }

  const openingCashValue = Number(openingCash) || 0;
  const totalExpected = rows.reduce((sum, row) => sum + row.expected, 0);
  const totalCounted = rows.reduce(
    (sum, row) => sum + countedValue(row.method, row.expected),
    0,
  );
  const variance = totalCounted - totalExpected;

  const cashRow = rows.find((row) => row.method === "cash");
  const cashCounted = cashRow ? countedValue(cashRow.method, cashRow.expected) : 0;

  const columns: Column<ReconciliationRow>[] = [
    {
      key: "method",
      header: "Payment method",
      render: (row) => (
        <span className="font-medium text-foreground">{row.label}</span>
      ),
    },
    {
      key: "expected",
      header: "Expected",
      className: "text-right",
      render: (row) => <span className="tabular-nums">{formatCurrency(row.expected)}</span>,
    },
    {
      key: "actual",
      header: "Counted",
      className: "text-right",
      render: (row) => (
        <Input
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          className="ml-auto h-9 w-28 text-right tabular-nums"
          value={counted[row.method] ?? String(row.expected)}
          onChange={(event) =>
            setCounted((prev) => ({ ...prev, [row.method]: event.target.value }))
          }
        />
      ),
    },
    {
      key: "variance",
      header: "Variance",
      className: "text-right",
      render: (row) => {
        const diff = countedValue(row.method, row.expected) - row.expected;
        return (
          <span
            className={
              diff === 0
                ? "tabular-nums text-muted"
                : diff > 0
                  ? "tabular-nums text-success"
                  : "tabular-nums text-danger"
            }
          >
            {diff > 0 ? "+" : ""}
            {formatCurrency(diff)}
          </span>
        );
      },
    },
  ];

  function handleExport() {
    const exportRows = rows.map((row) => {
      const actual = countedValue(row.method, row.expected);
      return {
        method: row.method,
        label: row.label,
        expected: row.expected,
        actual,
        variance: actual - row.expected,
      };
    });
    downloadCsv("daily-report.csv", exportRows, [
      "method",
      "label",
      "expected",
      "actual",
      "variance",
    ]);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Daily Report"
        description="Cash-up and payment reconciliation for a single trading day."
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
            <Field label="Report date">
              <Input
                type="date"
                value={reportDate}
                onChange={(event) => {
                  setReportDate(event.target.value);
                  setCounted({});
                }}
              />
            </Field>
            <Field label="Opening cash">
              <Input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={openingCash}
                onChange={(event) => setOpeningCash(event.target.value)}
              />
            </Field>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Opening cash"
          value={formatCurrency(openingCashValue)}
          hint="Float at start of day"
          icon={Landmark}
        />
        <StatCard
          label="Expected total"
          value={formatCurrency(totalExpected)}
          hint="Recorded sales"
          icon={Wallet}
          tone="info"
        />
        <StatCard
          label="Counted total"
          value={formatCurrency(totalCounted)}
          hint="Tendered takings"
          icon={Banknote}
          tone="warning"
        />
        <StatCard
          label="Variance"
          value={formatCurrency(variance)}
          hint={variance >= 0 ? "Over by" : "Short by"}
          icon={Wallet}
          tone={variance === 0 ? "primary" : variance > 0 ? "primary" : "danger"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Payment reconciliation</CardTitle>
            <Badge tone={variance === 0 ? "success" : variance > 0 ? "info" : "danger"}>
              {variance === 0 ? "Balanced" : variance > 0 ? "Over" : "Short"}
            </Badge>
          </CardHeader>
          <DataTable
            columns={columns}
            rows={rows}
            getRowKey={(row) => row.method}
            empty={
              <p className="py-6 text-center text-sm text-muted">
                No paid orders recorded for this date.
              </p>
            }
          />
          <div className="flex items-center justify-end gap-6 border-t border-border px-5 py-3 text-sm">
            <span className="text-muted">{formatNumber(dayOrders.length)} orders</span>
            <span className="font-semibold text-foreground">
              Total {formatCurrency(totalCounted)}
            </span>
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Summary</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4 text-sm">
            {rows.length === 0 ? (
              <p className="text-muted">No payments to reconcile for this date.</p>
            ) : (
              rows.map((row) => {
                const Icon = methodIcons[row.method as keyof typeof methodIcons] ?? Wallet;
                return (
                  <div
                    key={row.method}
                    className="flex items-center justify-between gap-3"
                  >
                    <span className="flex items-center gap-2 text-muted">
                      <Icon className="h-4 w-4" /> {row.label}
                    </span>
                    <span className="font-medium text-foreground">
                      {formatCurrency(countedValue(row.method, row.expected))}
                    </span>
                  </div>
                );
              })
            )}
            <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
              <span className="font-medium text-foreground">Total takings</span>
              <span className="font-semibold text-foreground">
                {formatCurrency(totalCounted)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium text-foreground">Closing cash</span>
              <span className="font-semibold text-foreground">
                {formatCurrency(openingCashValue + cashCounted)}
              </span>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
