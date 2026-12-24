"use client";

import { useMemo } from "react";
import { Tag } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { formatCurrency, formatDate } from "@/lib/format";

type Coupon = {
  id: string;
  code: string;
  type: "percentage" | "fixed";
  value: number;
  minOrder: number;
  used: number;
  maxUses: number;
  expiry: string;
  status: "active" | "scheduled" | "expired";
};

type CouponRow = {
  id: string;
  code: string;
  discount_type: string | null;
  value: number | null;
  min_order: number | null;
  max_uses: number | null;
  used_count: number | null;
  expires_at: string | null;
  is_active: boolean;
};

const statusTone: Record<Coupon["status"], "success" | "info" | "neutral"> = {
  active: "success",
  scheduled: "info",
  expired: "neutral",
};

const columns: Column<Coupon>[] = [
  {
    key: "code",
    header: "Code",
    render: (row) => (
      <span className="inline-flex items-center gap-2 font-mono font-medium text-foreground">
        <Tag className="h-3.5 w-3.5 text-muted" />
        {row.code}
      </span>
    ),
  },
  {
    key: "type",
    header: "Type",
    render: (row) => (
      <Badge tone={row.type === "percentage" ? "primary" : "neutral"}>
        {row.type === "percentage" ? "Percentage" : "Fixed"}
      </Badge>
    ),
  },
  {
    key: "value",
    header: "Value",
    className: "text-right",
    render: (row) =>
      row.type === "percentage"
        ? `${row.value}%`
        : formatCurrency(row.value),
  },
  {
    key: "minOrder",
    header: "Min order",
    className: "text-right",
    render: (row) => formatCurrency(row.minOrder),
  },
  {
    key: "usage",
    header: "Used / Max",
    className: "text-right",
    render: (row) => `${row.used} / ${row.maxUses}`,
  },
  { key: "expiry", header: "Expires", render: (row) => formatDate(row.expiry) },
  {
    key: "status",
    header: "Status",
    render: (row) => (
      <Badge tone={statusTone[row.status]}>
        {row.status.charAt(0).toUpperCase() + row.status.slice(1)}
      </Badge>
    ),
  },
];

const fields: CrudField<Coupon>[] = [
  { key: "code", label: "Code", span: 2, placeholder: "e.g. WELCOME10" },
  {
    key: "type",
    label: "Type",
    type: "select",
    options: ["percentage", "fixed"],
  },
  { key: "value", label: "Value", type: "number", step: "0.01" },
  {
    key: "minOrder",
    label: "Minimum order (SLE)",
    type: "number",
    step: "0.01",
  },
  { key: "used", label: "Times used", type: "number", step: "1" },
  { key: "maxUses", label: "Maximum uses", type: "number", step: "1" },
  { key: "expiry", label: "Expires", type: "date" },
  {
    key: "status",
    label: "Status",
    type: "select",
    options: ["active", "scheduled", "expired"],
  },
];

function deriveStatus(row: CouponRow): Coupon["status"] {
  if (row.expires_at && new Date(row.expires_at).getTime() < Date.now()) {
    return "expired";
  }
  return row.is_active ? "active" : "scheduled";
}

export default function CouponsPage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<CouponRow>(
    "coupons",
    {
      restaurantId,
      businessId: activeBusinessId,
      orderBy: { column: "created_at", ascending: false },
    },
  );

  const coupons = useMemo<Coupon[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        code: row.code,
        type: row.discount_type === "fixed" ? "fixed" : "percentage",
        value: Number(row.value ?? 0),
        minOrder: Number(row.min_order ?? 0),
        used: Number(row.used_count ?? 0),
        maxUses: Number(row.max_uses ?? 0),
        expiry: row.expires_at ? row.expires_at.slice(0, 10) : "",
        status: deriveStatus(row),
      })),
    [rows],
  );

  function toFields(payload: Record<string, unknown>) {
    const expiry = String(payload.expiry ?? "");
    const maxUses = Number(payload.maxUses) || 0;
    return {
      code: String(payload.code ?? ""),
      discount_type: payload.type === "fixed" ? "fixed" : "percentage",
      value: Number(payload.value) || 0,
      min_order: Number(payload.minOrder) || 0,
      max_uses: maxUses > 0 ? maxUses : null,
      used_count: Number(payload.used) || 0,
      expires_at: expiry ? new Date(expiry).toISOString() : null,
      is_active: payload.status === "active",
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Coupons"
        description="Create and manage discount codes for online and in-store orders."
      />

      <CrudTable
        initialRows={[]}
        rows={coupons}
        columns={columns}
        fields={fields}
        searchKeys={["code", "id"]}
        searchPlaceholder="Search coupons…"
        filter={{
          key: "status",
          label: "All statuses",
          options: ["active", "scheduled", "expired"],
        }}
        addLabel="New coupon"
        itemName="coupon"
        idPrefix="CPN"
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
