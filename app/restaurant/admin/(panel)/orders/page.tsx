"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Clock,
  CheckCircle2,
  ShoppingBag,
  Banknote,
  Lock,
  Plus,
  Search,
  Printer,
  Wallet,
  QrCode,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { DataTable, type Column } from "@/components/ui/data-table";
import { PaymentModal, type PaymentResult } from "@/components/pos/payment-modal";
import { ReceiptModal } from "@/components/receipt/receipt-modal";
import {
  useOrders,
  allowedStatusesFor,
  type LiveOrder,
  type OrderStatus,
} from "@/components/providers/orders-provider";
import { useToast } from "@/components/providers/toast-provider";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  PAYMENT_STATUS_LABELS,
  paymentMethodLabel,
  type PaymentMethod,
  type PaymentStatus,
} from "@/lib/payments";

const STATUS_OPTIONS: OrderStatus[] = [
  "new",
  "preparing",
  "ready",
  "served",
  "completed",
  "cancelled",
];

const statusTone: Record<OrderStatus, "warning" | "success" | "info" | "danger" | "neutral"> = {
  new: "warning",
  preparing: "warning",
  ready: "info",
  served: "info",
  completed: "success",
  cancelled: "danger",
};

const channelLabel: Record<string, "primary" | "neutral" | "info"> = {
  "dine-in": "primary",
  takeaway: "neutral",
  delivery: "info",
};

const paymentTone: Record<PaymentStatus, "success" | "warning" | "info" | "danger"> = {
  paid: "success",
  partial: "warning",
  split: "info",
  unpaid: "danger",
};

function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function paymentStatusLabel(status: string) {
  return PAYMENT_STATUS_LABELS[status as PaymentStatus] ?? status;
}

/** Local yyyy-mm-dd key for a date, used to bucket orders by calendar day. */
function dayKey(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftDays(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return dayKey(date);
}

/** From/to range for a quick date preset ("" = unbounded, i.e. all time). */
function datePresetRange(preset: string): { from: string; to: string } {
  const today = dayKey(new Date());
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const yesterday = shiftDays(-1);
      return { from: yesterday, to: yesterday };
    }
    case "last-7":
      return { from: shiftDays(-6), to: today };
    case "last-30":
      return { from: shiftDays(-29), to: today };
    case "this-month": {
      const now = new Date();
      return { from: dayKey(new Date(now.getFullYear(), now.getMonth(), 1)), to: today };
    }
    default:
      return { from: "", to: "" };
  }
}

export default function OrdersPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { orders, loading, updateOrderStatus, completePayment, saveSplitBill, markOrdersAttended } =
    useOrders();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentFilter, setPaymentFilter] = useState("all");
  // Defaults to today so the list matches the "Today's Orders" stat; change the
  // preset (or pick a custom range) to browse past orders.
  const [dateFilter, setDateFilter] = useState("today");
  const [fromDate, setFromDate] = useState(() => datePresetRange("today").from);
  const [toDate, setToDate] = useState(() => datePresetRange("today").to);
  const [paymentOrder, setPaymentOrder] = useState<LiveOrder | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<LiveOrder | null>(null);

  // Viewing this screen acknowledges every currently-new order.
  useEffect(() => {
    markOrdersAttended();
  }, [orders, markOrdersAttended]);

  const stats = useMemo(() => {
    const today = new Date().toDateString();
    // "Today" is strictly the current calendar date: when no order was placed
    // today the counts are zero rather than falling back to older orders.
    const todays = orders.filter(
      (order) => new Date(order.createdAt).toDateString() === today,
    );
    // Sales are recognised only once an order is completed — revenue counts only
    // orders completed today (by completion date); otherwise it is 0.
    const revenue = orders
      .filter(
        (order) =>
          order.status === "completed" &&
          !!order.completedAt &&
          !Number.isNaN(new Date(order.completedAt).getTime()) &&
          new Date(order.completedAt).toDateString() === today,
      )
      .reduce((sum, order) => sum + order.total, 0);
    return {
      total: todays.length,
      pending: todays.filter((order) =>
        order.status === "new" || order.status === "preparing",
      ).length,
      unpaid: todays.filter((order) => order.paymentStatus !== "paid").length,
      revenue,
    };
  }, [orders]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (dateFilter !== "all") {
        const key = dayKey(order.createdAt);
        if (fromDate && key < fromDate) return false;
        if (toDate && key > toDate) return false;
      }
      if (statusFilter !== "all" && order.status !== statusFilter) return false;
      if (paymentFilter === "unpaid" && order.paymentStatus === "paid") return false;
      if (paymentFilter === "paid" && order.paymentStatus !== "paid") return false;
      if (paymentFilter === "split" && !order.isSplit) return false;
      if (!needle) return true;
      return (
        order.code.toLowerCase().includes(needle) ||
        (order.tableLabel ?? "").toLowerCase().includes(needle) ||
        (order.customerName ?? "").toLowerCase().includes(needle)
      );
    });
  }, [orders, query, statusFilter, paymentFilter, dateFilter, fromDate, toDate]);

  async function recordPayment(result: PaymentResult) {
    if (!paymentOrder) return;
    const isSplit = result.paymentType === "split";
    if (isSplit && result.split) {
      await completePayment(paymentOrder.id, {
        paymentType: "split",
        amountPaid: result.amountPaid,
        changeDue: 0,
      });
      const ok = await saveSplitBill(
        paymentOrder.id,
        result.split.guestCount,
        result.split.shares,
        true,
      );
      if (!ok) return;
    } else {
      const ok = await completePayment(paymentOrder.id, {
        paymentType: result.paymentType as PaymentMethod,
        amountPaid: result.amountPaid,
        changeDue: result.changeDue,
      });
      if (!ok) return;
    }
    toast(`Payment recorded for ${paymentOrder.code}`);
    setPaymentOrder(null);
  }

  const columns: Column<LiveOrder>[] = [
    {
      key: "code",
      header: "Order",
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground">{row.code}</span>
          {row.source === "qr" ? (
            <Badge tone="info">
              <QrCode className="h-3 w-3" />
              Guest QR
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      key: "location",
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
      key: "channel",
      header: "Channel",
      render: (row) => (
        <Badge tone={channelLabel[row.channel] ?? "neutral"}>
          {titleCase(row.channel)}
        </Badge>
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
      key: "status",
      header: "Status",
      render: (row) => {
        const options = allowedStatusesFor(row.status);
        const canChange = options.length > 1;
        return (
          <div className="flex items-center gap-2">
            <Badge tone={statusTone[row.status]}>{titleCase(row.status)}</Badge>
            {canChange ? (
              <Select
                value={row.status}
                onChange={(event) =>
                  void updateOrderStatus(row.id, event.target.value as OrderStatus)
                }
                className="h-8 w-32 text-xs"
                aria-label={`Update status for ${row.code}`}
              >
                {options.map((status) => (
                  <option key={status} value={status}>
                    {titleCase(status)}
                  </option>
                ))}
              </Select>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs text-muted">
                <Lock className="h-3 w-3" />
                Final
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: "date",
      header: "Date",
      render: (row) => <span>{formatDate(row.createdAt)}</span>,
    },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <div className="flex items-center gap-2">
          {row.paymentStatus !== "paid" ? (
            <Button
              variant={row.paymentStatus === "unpaid" ? "primary" : "outline"}
              size="sm"
              onClick={() => setPaymentOrder(row)}
            >
              <Wallet className="h-3.5 w-3.5" />
              {row.paymentStatus === "unpaid" ? "Take payment" : "Complete"}
            </Button>
          ) : null}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setReceiptOrder(row)}
          >
            <Printer className="h-3.5 w-3.5" />
            Receipt
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orders"
        description="Live orders across dine-in, takeaway and delivery — updated in real time."
        actions={
          <Button onClick={() => router.push("/restaurant/admin/pos")}>
            <Plus className="h-4 w-4" />
            New order
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Today's Orders"
          value={String(stats.total)}
          hint={loading ? "Syncing…" : "Updated live"}
          icon={ShoppingBag}
          tone="primary"
        />
        <StatCard
          label="In Progress"
          value={String(stats.pending)}
          hint="Awaiting kitchen"
          icon={Clock}
          tone="warning"
        />
        <StatCard
          label="Needs payment"
          value={String(stats.unpaid)}
          hint="Unpaid or part-paid"
          icon={CheckCircle2}
          tone="info"
        />
        <StatCard
          label="Revenue"
          value={formatCurrency(stats.revenue)}
          hint="Today's total"
          icon={Banknote}
          tone="primary"
        />
      </div>

      <div className="rounded-2xl border border-border bg-surface shadow-sm">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative lg:max-w-xs lg:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search orders..."
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Select
              value={dateFilter}
              onChange={(event) => {
                const value = event.target.value;
                setDateFilter(value);
                if (value !== "custom") {
                  const range = datePresetRange(value);
                  setFromDate(range.from);
                  setToDate(range.to);
                }
              }}
              className="w-44"
              aria-label="Filter orders by date"
            >
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="last-7">Last 7 days</option>
              <option value="last-30">Last 30 days</option>
              <option value="this-month">This month</option>
              <option value="custom">Custom range</option>
              <option value="all">All time</option>
            </Select>
            {dateFilter !== "all" ? (
              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  value={fromDate}
                  onChange={(event) => {
                    setFromDate(event.target.value);
                    setDateFilter("custom");
                  }}
                  className="w-40"
                  aria-label="From date"
                />
                <span className="text-xs text-muted">to</span>
                <Input
                  type="date"
                  value={toDate}
                  onChange={(event) => {
                    setToDate(event.target.value);
                    setDateFilter("custom");
                  }}
                  className="w-40"
                  aria-label="To date"
                />
              </div>
            ) : null}
            <Select
              value={paymentFilter}
              onChange={(event) => setPaymentFilter(event.target.value)}
              className="w-44"
            >
              <option value="all">All payments</option>
              <option value="unpaid">Needs payment</option>
              <option value="paid">Paid</option>
              <option value="split">Split bills</option>
            </Select>
            <Select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="w-44"
            >
              <option value="all">All statuses</option>
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {titleCase(status)}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <DataTable
          columns={columns}
          rows={filtered}
          getRowKey={(row) => row.id}
          empty={
            <div className="flex flex-col items-center gap-1 py-6 text-center">
              <ShoppingBag className="h-5 w-5 text-muted" />
              <p className="text-sm font-medium text-foreground">No orders found</p>
              <p className="text-xs text-muted">
                No orders match the selected date range or filters.
              </p>
            </div>
          }
        />
      </div>

      <PaymentModal
        open={paymentOrder !== null}
        onClose={() => setPaymentOrder(null)}
        onConfirm={recordPayment}
        total={paymentOrder?.total ?? 0}
        title="Record payment"
        description={
          paymentOrder
            ? `Complete the payment for ${paymentOrder.code}.`
            : undefined
        }
        confirmLabel="Save payment"
      />

      <ReceiptModal
        order={receiptOrder}
        open={receiptOrder !== null}
        onClose={() => setReceiptOrder(null)}
      />
    </div>
  );
}
