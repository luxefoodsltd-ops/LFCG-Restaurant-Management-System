"use client";

import { useMemo, useState } from "react";
import { ReceiptText, Search, Printer, Eye } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { DataTable, type Column } from "@/components/ui/data-table";
import { ReceiptModal } from "@/components/receipt/receipt-modal";
import {
  useOrders,
  type LiveOrder,
} from "@/components/providers/orders-provider";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  PAYMENT_STATUS_LABELS,
  paymentMethodLabel,
  type PaymentStatus,
} from "@/lib/payments";

const paymentTone: Record<PaymentStatus, "success" | "warning" | "info" | "danger"> = {
  paid: "success",
  partial: "warning",
  split: "info",
  unpaid: "danger",
};

function paymentStatusLabel(status: string) {
  return PAYMENT_STATUS_LABELS[status as PaymentStatus] ?? status;
}

export default function ReceiptsPage() {
  const { orders, loading } = useOrders();
  const [query, setQuery] = useState("");
  const [range, setRange] = useState("all");
  const [receiptOrder, setReceiptOrder] = useState<LiveOrder | null>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const now = Date.now();
    return orders.filter((order) => {
      if (range === "today") {
        if (new Date(order.createdAt).toDateString() !== new Date().toDateString()) {
          return false;
        }
      }
      if (range === "week" && now - new Date(order.createdAt).getTime() > 7 * 86_400_000) {
        return false;
      }
      if (range === "month" && now - new Date(order.createdAt).getTime() > 30 * 86_400_000) {
        return false;
      }
      if (!needle) return true;
      return (
        order.code.toLowerCase().includes(needle) ||
        (order.tableLabel ?? "").toLowerCase().includes(needle) ||
        (order.customerName ?? "").toLowerCase().includes(needle)
      );
    });
  }, [orders, query, range]);

  const columns: Column<LiveOrder>[] = [
    {
      key: "receipt",
      header: "Receipt no.",
      render: (row) => (
        <span className="font-medium text-foreground">{row.code}</span>
      ),
    },
    {
      key: "customer",
      header: "Customer / Table",
      render: (row) => (
        <span>{row.customerName ?? row.tableLabel ?? "Walk-in"}</span>
      ),
    },
    {
      key: "items",
      header: "Items",
      render: (row) => (
        <span>{row.items.reduce((sum, item) => sum + item.quantity, 0)} items</span>
      ),
    },
    {
      key: "total",
      header: "Total",
      render: (row) => (
        <span className="font-medium text-foreground">
          {formatCurrency(row.total)}
        </span>
      ),
    },
    {
      key: "payment",
      header: "Payment",
      render: (row) => (
        <div className="flex flex-col gap-1">
          <Badge tone={paymentTone[row.paymentStatus as PaymentStatus] ?? "neutral"}>
            {paymentStatusLabel(row.paymentStatus)}
          </Badge>
          <span className="text-xs text-muted">
            {row.isSplit ? "Split bill" : paymentMethodLabel(row.paymentType)}
          </span>
        </div>
      ),
    },
    {
      key: "date",
      header: "Issued",
      render: (row) => <span>{formatDate(row.createdAt)}</span>,
    },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setReceiptOrder(row)}>
            <Eye className="h-3.5 w-3.5" />
            View
          </Button>
          <Button variant="outline" size="sm" onClick={() => setReceiptOrder(row)}>
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Receipts"
        description="Every completed order is stored here and can be reprinted at any time."
      />

      <div className="rounded-2xl border border-border bg-surface shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative sm:max-w-xs sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search receipts..."
              className="pl-9"
            />
          </div>
          <Select
            value={range}
            onChange={(event) => setRange(event.target.value)}
            className="sm:w-44"
          >
            <option value="all">All time</option>
            <option value="today">Today</option>
            <option value="week">Last 7 days</option>
            <option value="month">Last 30 days</option>
          </Select>
        </div>

        <DataTable
          columns={columns}
          rows={filtered}
          getRowKey={(row) => row.id}
          empty={
            <div className="flex flex-col items-center gap-1 py-6 text-center">
              <ReceiptText className="h-5 w-5 text-muted" />
              <p className="text-sm font-medium text-foreground">No receipts found</p>
              <p className="text-xs text-muted">
                {loading
                  ? "Loading saved receipts…"
                  : "Receipts are saved automatically for every order."}
              </p>
            </div>
          }
        />
      </div>

      <ReceiptModal
        order={receiptOrder}
        open={receiptOrder !== null}
        onClose={() => setReceiptOrder(null)}
      />
    </div>
  );
}
