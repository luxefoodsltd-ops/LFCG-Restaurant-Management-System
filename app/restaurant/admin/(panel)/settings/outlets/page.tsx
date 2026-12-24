"use client";

import { useMemo } from "react";
import { Building2, MapPin, Phone } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";

type Outlet = {
  id: string;
  name: string;
  address: string;
  phone: string;
  status: "Active" | "Inactive";
};

type OutletRow = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  is_active: boolean;
};

const statusOptions = ["Active", "Inactive"];

const columns: Column<Outlet>[] = [
  {
    key: "name",
    header: "Outlet",
    render: (row) => (
      <span className="flex items-center gap-2 font-medium text-foreground">
        <Building2 className="h-4 w-4 text-muted" />
        {row.name}
      </span>
    ),
  },
  {
    key: "address",
    header: "Address",
    render: (row) => (
      <span className="flex items-center gap-2">
        <MapPin className="h-4 w-4 text-muted" />
        {row.address}
      </span>
    ),
  },
  {
    key: "phone",
    header: "Phone",
    render: (row) => (
      <span className="flex items-center gap-2">
        <Phone className="h-4 w-4 text-muted" />
        {row.phone}
      </span>
    ),
  },
  {
    key: "status",
    header: "Status",
    className: "text-right",
    render: (row) => (
      <Badge tone={row.status === "Active" ? "success" : "neutral"}>{row.status}</Badge>
    ),
  },
];

const fields: CrudField<Outlet>[] = [
  { key: "name", label: "Outlet name", span: 2, placeholder: "e.g. Lumley (Main)" },
  { key: "address", label: "Address", span: 2, placeholder: "Street address, city" },
  { key: "phone", label: "Phone", placeholder: "+232 XX XXX XXX" },
  { key: "status", label: "Status", type: "select", options: statusOptions },
];

export default function OutletsSettingsPage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<OutletRow>("outlets", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "name" },
  });

  const outlets = useMemo<Outlet[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        address: row.address ?? "",
        phone: row.phone ?? "",
        status: row.is_active ? "Active" : "Inactive",
      })),
    [rows],
  );

  function toFields(payload: Record<string, unknown>) {
    return {
      name: String(payload.name ?? ""),
      address: String(payload.address ?? "") || null,
      phone: String(payload.phone ?? "") || null,
      is_active: payload.status === "Active",
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Outlets"
        description="Manage the physical branches of your restaurant."
      />
      <CrudTable
        initialRows={[]}
        rows={outlets}
        columns={columns}
        fields={fields}
        searchKeys={["name", "address", "phone"]}
        searchPlaceholder="Search outlets..."
        filter={{ key: "status", label: "All statuses", options: statusOptions }}
        addLabel="Add outlet"
        itemName="outlet"
        idPrefix="OUT"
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
