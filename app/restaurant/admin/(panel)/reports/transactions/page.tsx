"use client";

import { useMemo, useState } from "react";
import { Download, QrCode, Search, Users } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/input";
import { DataTable, type Column } from "@/components/ui/data-table";
import { useOrders, type LiveOrder } from "@/components/providers/orders-provider";
import { downloadCsv } from "@/lib/csv";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { paymentMethodLabel } from "@/lib/payments";

type Party = "all" | "staff" | "customers";

type Transaction = LiveOrder & {
  party: "staff" | "customers";
  partyName: string;
};

function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export default function TransactionsReportPage() {
  const { orders, loading } = useOrders();
  const [party, setParty] = useState<Party>("all");
  const [person, setPerson] = useState("all");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");

  const transactions = useMemo<Transaction[]>(
    () =>
      orders.map((order) => {
        const isCustomer = order.source === "qr" || Boolean(order.customerName);
        return {
          ...order,
          party: isCustomer ? "customers" : "staff",
          partyName: isCustomer
            ? order.customerName ?? "Guest (QR)"
            : order.createdByName ?? "Unknown staff",
        };
      }),
    [orders],
  );

  const personOptions = useMemo(() => {
    const scoped =
      party === "staff"
        ? transactions.filter((t) => t.party === "staff")
        : party === "customers"
          ? transactions.filter((t) => t.party === "customers")
          : transactions;
    return Array.from(new Set(scoped.map((t) => t.partyName))).sort();
  }, [transactions, party]);

  const statusOptions = useMemo(
    () => Array.from(new Set(orders.map((order) => order.status))).sort(),
    [orders],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return transactions.filter((txn) => {
      if (party !== "all" && txn.party !== party) return false;
      if (person !== "all" && txn.partyName !== person) return false;
      if (status !== "all" && txn.status !== status) return false;
      if (!needle) return true;
      return (
        txn.code.toLowerCase().includes(needle) ||
        txn.partyName.toLowerCase().includes(needle) ||
        (txn.tableLabel ?? "").toLowerCase().includes(needle)
      );
    });
  }, [transactions, party, person, status, query]);

  const total = filtered.reduce((sum, txn) => sum + txn.total, 0);

  const columns: Column<Transaction>[] = [
    {
      key: "code",
      header: "Order",
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-medium text-foreground">{row.code}</span>
          {row.source === "qr" ? (
            <Badge tone="info">
              <QrCode className="h-3 w-3" />
              QR
            </Badge>
          ) : null}
        </div>
      ),
    },
    {
      key: "party",
      header: "Type",
      render: (row) => (
        <Badge tone={row.party === "staff" ? "primary" : "neutral"}>
          {row.party === "staff" ? "Staff" : "Customer"}
        </Badge>
      ),
    },
    {
      key: "partyName",
      header: "User / Customer",
      render: (row) => <span className="font-medium text-foreground">{row.partyName}</span>,
    },
    {
      key: "table",
      header: "Table",
      render: (row) => <span>{row.tableLabel ?? "—"}</span>,
    },
    {
      key: "items",
      header: "Items",
      className: "text-right",
      render: (row) => (
        <span className="tabular-nums">
          {row.items.reduce((sum, item) => sum + item.quantity, 0)}
        </span>
      ),
    },
    {
      key: "total",
      header: "Total",
      className: "text-right",
      render: (row) => (
        <span className="tabular-nums font-medium text-foreground">
          {formatCurrency(row.total)}
        </span>
      ),
    },
    {
      key: "payment",
      header: "Payment",
      render: (row) => (
        <div className="flex flex-col gap-1">
          <Badge tone={row.paymentStatus === "paid" ? "success" : "warning"}>
            {titleCase(row.paymentStatus)}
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
      render: (row) => (
        <Badge tone={row.status === "completed" ? "success" : "info"}>
          {titleCase(row.status)}
        </Badge>
      ),
    },
    {
      key: "createdAt",
      header: "Date",
      render: (row) => <span>{formatDateTime(row.createdAt)}</span>,
    },
  ];

  function handleExport() {
    downloadCsv(
      "transactions.csv",
      filtered.map((txn) => ({
        code: txn.code,
        party: txn.party,
        partyName: txn.partyName,
        table: txn.tableLabel ?? "",
        items: txn.items.reduce((sum, item) => sum + item.quantity, 0),
        total: txn.total,
        paymentStatus: txn.paymentStatus,
        paymentType: txn.isSplit ? "split" : txn.paymentType ?? "",
        status: txn.status,
        createdAt: txn.createdAt,
      })),
      [
        "code",
        "party",
        "partyName",
        "table",
        "items",
        "total",
        "paymentStatus",
        "paymentType",
        "status",
        "createdAt",
      ],
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transactions"
        description="Every order as a transaction, by staff or customer. Filter to reconcile who did what."
        actions={
          <Button variant="outline" onClick={handleExport}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="relative sm:max-w-xs sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search transactions..."
              className="pl-9"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Select
              value={party}
              onChange={(event) => {
                setParty(event.target.value as Party);
                setPerson("all");
              }}
              className="sm:w-40"
            >
              <option value="all">All transactions</option>
              <option value="staff">By staff</option>
              <option value="customers">By customers</option>
            </Select>
            <Select
              value={person}
              onChange={(event) => setPerson(event.target.value)}
              className="sm:w-48"
            >
              <option value="all">
                {party === "customers"
                  ? "All customers"
                  : party === "staff"
                    ? "All staff"
                    : "All users"}
              </option>
              {personOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
            <Select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="sm:w-40"
            >
              <option value="all">All statuses</option>
              {statusOptions.map((option) => (
                <option key={option} value={option}>
                  {titleCase(option)}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <CardHeader className="pt-4">
          <CardTitle className="flex items-center gap-2">
            <Users className="h-4 w-4" />
            {filtered.length} transaction{filtered.length === 1 ? "" : "s"}
          </CardTitle>
          <span className="text-sm font-semibold text-foreground">
            {formatCurrency(total)}
          </span>
        </CardHeader>
        <DataTable
          columns={columns}
          rows={filtered}
          getRowKey={(row) => row.id}
          empty={
            <p className="py-6 text-center text-sm text-muted">
              {loading ? "Loading transactions…" : "No transactions match your filters."}
            </p>
          }
        />
      </Card>
    </div>
  );
}
