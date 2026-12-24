"use client";

import { useMemo, useState } from "react";
import { Download, Utensils, Users, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { downloadCsv } from "@/lib/csv";
import { formatCurrency, formatDate, formatNumber } from "@/lib/format";

type StaffMealRecord = {
  id: string;
  staff_name: string;
  role: string | null;
  item_name: string;
  amount: number | string | null;
  created_at: string;
};

type StaffMealRow = {
  id: string;
  staff: string;
  role: string;
  date: string;
  item: string;
  cost: number;
};

function toDateKey(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toNumber(value: number | string | null) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
}

export default function StaffMealsReportPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();

  const { rows: records } = useSupabaseTable<StaffMealRecord>("staff_meals", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "created_at", ascending: false },
  });

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [role, setRole] = useState("all");

  const allRows = useMemo<StaffMealRow[]>(
    () =>
      records.map((row) => ({
        id: row.id,
        staff: row.staff_name,
        role: row.role ?? "—",
        date: toDateKey(row.created_at),
        item: row.item_name,
        cost: toNumber(row.amount),
      })),
    [records],
  );

  const roles = useMemo(() => {
    const set = new Set<string>();
    for (const row of allRows) if (row.role !== "—") set.add(row.role);
    return Array.from(set).sort();
  }, [allRows]);

  const rows = useMemo<StaffMealRow[]>(
    () =>
      allRows.filter((row) => {
        if (from && row.date < from) return false;
        if (to && row.date > to) return false;
        if (role !== "all" && row.role.toLowerCase() !== role.toLowerCase())
          return false;
        return true;
      }),
    [allRows, from, to, role],
  );

  const totalCost = rows.reduce((sum, row) => sum + row.cost, 0);
  const uniqueStaff = new Set(rows.map((row) => row.staff)).size;
  const avgCost = rows.length > 0 ? totalCost / rows.length : 0;

  const columns: Column<StaffMealRow>[] = [
    {
      key: "staff",
      header: "Staff",
      render: (row) => (
        <span className="font-medium text-foreground">{row.staff}</span>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (row) => <Badge tone="neutral">{row.role}</Badge>,
    },
    {
      key: "date",
      header: "Date",
      render: (row) => <span>{formatDate(row.date)}</span>,
    },
    {
      key: "item",
      header: "Meal",
      render: (row) => <span>{row.item}</span>,
    },
    {
      key: "cost",
      header: "Cost",
      className: "text-right",
      render: (row) => (
        <span className="tabular-nums font-semibold text-foreground">
          {formatCurrency(row.cost)}
        </span>
      ),
    },
  ];

  function handleExport() {
    downloadCsv(
      "staff-meals-report.csv",
      rows.map((row) => ({
        staff: row.staff,
        role: row.role,
        date: row.date,
        item: row.item,
        cost: row.cost,
      })),
      ["staff", "role", "date", "item", "cost"],
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Meals Report"
        description="Internal staff meal consumption and cost for the selected period."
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
            <Field label="Role">
              <Select
                value={role}
                onChange={(event) => setRole(event.target.value)}
              >
                <option value="all">All roles</option>
                {roles.map((item) => (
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
          label="Total meal cost"
          value={formatCurrency(totalCost)}
          hint="Selected period"
          icon={Wallet}
        />
        <StatCard
          label="Meals served"
          value={formatNumber(rows.length)}
          hint="Individual servings"
          icon={Utensils}
          tone="info"
        />
        <StatCard
          label="Staff served"
          value={formatNumber(uniqueStaff)}
          hint="Distinct employees"
          icon={Users}
          tone="warning"
        />
        <StatCard
          label="Avg. meal cost"
          value={formatCurrency(avgCost)}
          hint="Per serving"
          icon={Utensils}
          tone="primary"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Staff meal log</CardTitle>
        </CardHeader>
        <DataTable
          columns={columns}
          rows={rows}
          getRowKey={(row) => row.id}
          empty={
            <p className="py-6 text-center text-sm text-muted">
              No staff meals recorded for the selected period.
            </p>
          }
        />
      </Card>
    </div>
  );
}
