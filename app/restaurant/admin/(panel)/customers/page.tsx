"use client";

import { useMemo } from "react";
import { Users, UserPlus, Crown, Wallet } from "lucide-react";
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

type Customer = {
  id: string;
  name: string;
  phone: string;
  email: string;
  points: number;
  totalSpent: number;
  joined: string;
  loyalty: boolean;
};

type CustomerRow = {
  id: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  loyalty_points: number;
  total_spent: number | string;
  created_at: string;
};

const columns: Column<Customer>[] = [
  {
    key: "name",
    header: "Customer",
    render: (row) => (
      <div>
        <p className="font-medium text-foreground">{row.name}</p>
        <p className="text-xs text-muted">{row.id.slice(0, 8)}</p>
      </div>
    ),
  },
  { key: "phone", header: "Phone", render: (row) => row.phone || "—" },
  { key: "email", header: "Email", render: (row) => row.email || "—" },
  {
    key: "points",
    header: "Points",
    className: "text-right",
    render: (row) => formatNumber(row.points),
  },
  {
    key: "totalSpent",
    header: "Total spent",
    className: "text-right",
    render: (row) => (
      <span className="font-medium text-foreground">
        {formatCurrency(row.totalSpent)}
      </span>
    ),
  },
  { key: "joined", header: "Joined", render: (row) => formatDate(row.joined) },
  {
    key: "loyalty",
    header: "Loyalty",
    render: (row) =>
      row.loyalty ? (
        <Badge tone="primary">Member</Badge>
      ) : (
        <Badge tone="neutral">Guest</Badge>
      ),
  },
];

const fields: CrudField<Customer>[] = [
  {
    key: "name",
    label: "Full name",
    span: 2,
    placeholder: "e.g. Aminata Kamara",
  },
  { key: "phone", label: "Phone", placeholder: "e.g. +232 76 000 000" },
  { key: "email", label: "Email", placeholder: "e.g. name@example.com" },
  { key: "points", label: "Loyalty points", type: "number", step: "1" },
  {
    key: "totalSpent",
    label: "Total spent (SLE)",
    type: "number",
    step: "0.01",
  },
];

export default function CustomersPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<CustomerRow>(
    "customers",
    {
      restaurantId,
      businessId: activeBusinessId,
      orderBy: { column: "created_at", ascending: false },
    },
  );

  const customers = useMemo<Customer[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        name: row.full_name,
        phone: row.phone ?? "",
        email: row.email ?? "",
        points: row.loyalty_points,
        totalSpent:
          typeof row.total_spent === "string"
            ? Number(row.total_spent)
            : row.total_spent,
        joined: row.created_at,
        loyalty: row.loyalty_points > 0,
      })),
    [rows],
  );

  const loyaltyMembers = customers.filter((c) => c.loyalty).length;
  const totalSpent = customers.reduce((sum, c) => sum + c.totalSpent, 0);

  function toFields(payload: Record<string, unknown>) {
    return {
      full_name: String(payload.name ?? ""),
      phone: String(payload.phone ?? "") || null,
      email: String(payload.email ?? "") || null,
      loyalty_points: Number(payload.points) || 0,
      total_spent: Number(payload.totalSpent) || 0,
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        description="View your customer base, spending and loyalty membership."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Customers"
          value={formatNumber(customers.length)}
          hint="Registered guests"
          icon={Users}
        />
        <StatCard
          label="New This Month"
          value={formatNumber(
            customers.filter(
              (c) => new Date(c.joined).getMonth() === new Date().getMonth(),
            ).length,
          )}
          hint="Joined this month"
          icon={UserPlus}
          tone="info"
        />
        <StatCard
          label="Loyalty Members"
          value={formatNumber(loyaltyMembers)}
          hint={`${
            customers.length
              ? Math.round((loyaltyMembers / customers.length) * 100)
              : 0
          }% of customers`}
          icon={Crown}
          tone="warning"
        />
        <StatCard
          label="Total Spent"
          value={formatCurrency(totalSpent)}
          hint="Lifetime, all customers"
          icon={Wallet}
          tone="primary"
        />
      </div>

      <CrudTable
        initialRows={[]}
        rows={customers}
        columns={columns}
        fields={fields}
        searchKeys={["name", "phone", "email"]}
        searchPlaceholder="Search customers…"
        addLabel="Add customer"
        itemName="customer"
        idPrefix="CUS"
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
