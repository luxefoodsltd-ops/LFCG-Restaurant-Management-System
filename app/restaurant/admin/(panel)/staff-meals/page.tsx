"use client";

import { useMemo } from "react";
import { Utensils, Wallet, Users, CalendarDays } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { formatCurrency, formatNumber, formatDate } from "@/lib/format";

type StaffMeal = {
  id: string;
  staff: string;
  role: string;
  item: string;
  amount: number;
  date: string;
};

type StaffMealRow = {
  id: string;
  staff_name: string;
  role: string | null;
  item_name: string;
  amount: number | null;
  created_at: string;
};

const columns: Column<StaffMeal>[] = [
  {
    key: "staff",
    header: "Staff",
    render: (row) => (
      <div>
        <p className="font-medium text-foreground">{row.staff}</p>
        <p className="text-xs text-muted">{row.id}</p>
      </div>
    ),
  },
  {
    key: "role",
    header: "Role",
    render: (row) => (row.role ? <Badge tone="info">{row.role}</Badge> : <span>—</span>),
  },
  { key: "item", header: "Meal", render: (row) => row.item },
  {
    key: "amount",
    header: "Amount",
    className: "text-right",
    render: (row) => (
      <span className="font-medium text-foreground">
        {formatCurrency(row.amount)}
      </span>
    ),
  },
  { key: "date", header: "Date", render: (row) => formatDate(row.date) },
];

const fields: CrudField<StaffMeal>[] = [
  {
    key: "staff",
    label: "Staff member",
    span: 2,
    placeholder: "e.g. Mohamed Sesay",
  },
  { key: "role", label: "Role", placeholder: "e.g. Head Chef" },
  {
    key: "item",
    label: "Meal",
    span: 2,
    placeholder: "e.g. Jollof Rice & Chicken",
  },
  { key: "amount", label: "Amount (SLE)", type: "number", step: "0.01" },
  { key: "date", label: "Date", type: "date" },
];

function toDateInput(value: string) {
  return value ? value.slice(0, 10) : "";
}

export default function StaffMealsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<StaffMealRow>(
    "staff_meals",
    { restaurantId, businessId: activeBusinessId, orderBy: { column: "created_at", ascending: false } },
  );

  const staffMeals = useMemo<StaffMeal[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        staff: row.staff_name,
        role: row.role ?? "",
        item: row.item_name,
        amount: Number(row.amount ?? 0),
        date: toDateInput(row.created_at),
      })),
    [rows],
  );

  const stats = useMemo(() => {
    const now = new Date();
    const monthly = rows.filter((row) => {
      const date = new Date(row.created_at);
      return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
    });
    const total = monthly.reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
    const staffCount = new Set(
      monthly.map((row) => (row.staff_name ?? "").trim()).filter(Boolean),
    ).size;
    return {
      count: monthly.length,
      total,
      staffCount,
      avg: monthly.length ? total / monthly.length : 0,
    };
  }, [rows]);

  function toFields(payload: Record<string, unknown>) {
    const dateValue = String(payload.date ?? "");
    return {
      staff_name: String(payload.staff ?? ""),
      role: payload.role ? String(payload.role) : null,
      item_name: String(payload.item ?? ""),
      amount: Number(payload.amount) || 0,
      created_at: dateValue ? new Date(dateValue).toISOString() : new Date().toISOString(),
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Meals"
        description="Track complimentary and discounted meals taken by staff."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Meals This Month"
          value={formatNumber(stats.count)}
          hint="Across all outlets"
          icon={Utensils}
        />
        <StatCard
          label="Total Value"
          value={formatCurrency(stats.total)}
          hint="At menu price"
          icon={Wallet}
          tone="info"
        />
        <StatCard
          label="Staff Served"
          value={formatNumber(stats.staffCount)}
          hint="Active staff members"
          icon={Users}
          tone="warning"
        />
        <StatCard
          label="Avg. Per Meal"
          value={formatCurrency(stats.avg)}
          hint="This month"
          icon={CalendarDays}
          tone="primary"
        />
      </div>

      <CrudTable
        initialRows={[]}
        rows={staffMeals}
        columns={columns}
        fields={fields}
        searchKeys={["staff", "id", "item"]}
        searchPlaceholder="Search staff meals…"
        addLabel="Add meal"
        itemName="staff meal"
        idPrefix="SM"
        onCreate={async (payload) => {
          const { error } = await insert({
            ...toFields(payload),
            restaurant_id: restaurantId,
            business_id: activeBusinessId ?? null,
          });
          if (error) toast(error, "danger");
        }}
        onUpdate={async (row, payload) => {
          const { error } = await update(row.id, toFields(payload));
          if (error) toast(error, "danger");
        }}
        onDelete={async (row) => {
          const { error } = await remove(row.id);
          if (error) toast(error, "danger");
        }}
      />
    </div>
  );
}
