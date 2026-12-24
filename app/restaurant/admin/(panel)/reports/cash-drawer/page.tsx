"use client";

import { useMemo, useState } from "react";
import { Banknote, Download, Search, Smartphone, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { downloadCsv } from "@/lib/csv";
import { formatCurrency, formatDateTime } from "@/lib/format";

type CashDrawerRow = {
  id: string;
  user_name: string | null;
  user_email: string | null;
  cash_amount: number | string;
  mobile_money_amount: number | string;
  note: string | null;
  created_at: string;
};

type CashDrawerEntry = {
  id: string;
  handoverBy: string;
  email: string;
  cash: number;
  mobile: number;
  total: number;
  note: string;
  createdAt: string;
};

function toNumber(value: number | string | null | undefined) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
}

export default function CashDrawerReportPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const [query, setQuery] = useState("");
  const [staffFilter, setStaffFilter] = useState("all");

  const { rows, loading } = useSupabaseTable<CashDrawerRow>("cash_drawer_entries", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "created_at", ascending: false },
  });

  const entries = useMemo<CashDrawerEntry[]>(
    () =>
      rows.map((row) => {
        const cash = toNumber(row.cash_amount);
        const mobile = toNumber(row.mobile_money_amount);
        return {
          id: row.id,
          handoverBy: row.user_name ?? "Unknown",
          email: row.user_email ?? "",
          cash,
          mobile,
          total: cash + mobile,
          note: row.note ?? "",
          createdAt: row.created_at,
        };
      }),
    [rows],
  );

  const staffOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of entries) {
      const key = entry.email || entry.handoverBy;
      if (!map.has(key)) map.set(key, entry.handoverBy);
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [entries]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (staffFilter !== "all") {
        const key = entry.email || entry.handoverBy;
        if (key !== staffFilter) return false;
      }
      if (!needle) return true;
      return (
        entry.handoverBy.toLowerCase().includes(needle) ||
        entry.email.toLowerCase().includes(needle) ||
        entry.note.toLowerCase().includes(needle)
      );
    });
  }, [entries, query, staffFilter]);

  const totals = useMemo(() => {
    const cash = filtered.reduce((sum, entry) => sum + entry.cash, 0);
    const mobile = filtered.reduce((sum, entry) => sum + entry.mobile, 0);
    return { cash, mobile, total: cash + mobile, count: filtered.length };
  }, [filtered]);

  const columns: Column<CashDrawerEntry>[] = [
    {
      key: "createdAt",
      header: "Recorded",
      render: (row) => <span>{formatDateTime(row.createdAt)}</span>,
    },
    {
      key: "handoverBy",
      header: "Handed over by",
      render: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.handoverBy}</p>
          {row.email ? <p className="text-xs text-muted">{row.email}</p> : null}
        </div>
      ),
    },
    {
      key: "cash",
      header: "Cash tray",
      className: "text-right",
      render: (row) => <span className="tabular-nums">{formatCurrency(row.cash)}</span>,
    },
    {
      key: "mobile",
      header: "Mobile money",
      className: "text-right",
      render: (row) => <span className="tabular-nums">{formatCurrency(row.mobile)}</span>,
    },
    {
      key: "total",
      header: "Total left",
      className: "text-right",
      render: (row) => (
        <span className="tabular-nums font-semibold text-foreground">
          {formatCurrency(row.total)}
        </span>
      ),
    },
    {
      key: "note",
      header: "Note",
      render: (row) => <span className="text-muted">{row.note || "—"}</span>,
    },
  ];

  function handleExport() {
    downloadCsv(
      "cash-drawer.csv",
      filtered.map((entry) => ({
        handoverBy: entry.handoverBy,
        email: entry.email,
        cash: entry.cash,
        mobile: entry.mobile,
        total: entry.total,
        note: entry.note,
        createdAt: entry.createdAt,
      })),
      ["createdAt", "handoverBy", "email", "cash", "mobile", "total", "note"],
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cash Drawer"
        description="Cash and mobile-money floats each user leaves at sign-out, with the user's name and email."
        actions={
          <Button variant="outline" onClick={handleExport}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Cash in trays"
          value={formatCurrency(totals.cash)}
          hint={`${totals.count} handovers`}
          icon={Banknote}
        />
        <StatCard
          label="Mobile money"
          value={formatCurrency(totals.mobile)}
          hint="Recorded float"
          icon={Smartphone}
          tone="info"
        />
        <StatCard
          label="Total handed over"
          value={formatCurrency(totals.total)}
          hint={loading ? "Syncing…" : "Live"}
          icon={Wallet}
          tone="primary"
        />
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative sm:max-w-xs sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search by user, email or note..."
              className="pl-9"
            />
          </div>
          <Select
            value={staffFilter}
            onChange={(event) => setStaffFilter(event.target.value)}
            className="sm:w-56"
          >
            <option value="all">All users</option>
            {staffOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>

        <CardHeader className="pt-4">
          <CardTitle>Handover history</CardTitle>
        </CardHeader>
        <DataTable
          columns={columns}
          rows={filtered}
          getRowKey={(row) => row.id}
          empty={
            <p className="py-6 text-center text-sm text-muted">
              No cash handovers recorded yet.
            </p>
          }
        />
      </Card>
    </div>
  );
}
