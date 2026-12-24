"use client";

import { useMemo } from "react";
import { ChefHat, Printer } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";

type Kitchen = {
  id: string;
  name: string;
  station: string;
  printers: number;
  status: "Online" | "Offline";
};

type KitchenRow = {
  id: string;
  name: string;
  location: string | null;
  printers: number;
  is_active: boolean;
};

const statusOptions = ["Online", "Offline"];

const columns: Column<Kitchen>[] = [
  {
    key: "name",
    header: "Kitchen",
    render: (row) => (
      <span className="flex items-center gap-2 font-medium text-foreground">
        <ChefHat className="h-4 w-4 text-muted" />
        {row.name}
      </span>
    ),
  },
  {
    key: "station",
    header: "Station",
    render: (row) => <span>{row.station}</span>,
  },
  {
    key: "printers",
    header: "Printers",
    render: (row) => (
      <span className="flex items-center gap-2">
        <Printer className="h-4 w-4 text-muted" />
        {row.printers} connected
      </span>
    ),
  },
  {
    key: "status",
    header: "Status",
    className: "text-right",
    render: (row) => (
      <Badge tone={row.status === "Online" ? "success" : "danger"}>{row.status}</Badge>
    ),
  },
];

const fields: CrudField<Kitchen>[] = [
  { key: "name", label: "Kitchen name", span: 2, placeholder: "e.g. Main Kitchen" },
  { key: "station", label: "Station", placeholder: "e.g. Hot line" },
  { key: "printers", label: "Connected printers", type: "number" },
  { key: "status", label: "Status", type: "select", options: statusOptions },
];

export default function KitchensSettingsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<KitchenRow>("kitchens", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "name" },
  });

  const kitchens = useMemo<Kitchen[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        station: row.location ?? "",
        printers: row.printers,
        status: row.is_active ? "Online" : "Offline",
      })),
    [rows],
  );

  function toFields(payload: Record<string, unknown>) {
    return {
      name: String(payload.name ?? ""),
      location: String(payload.station ?? "") || null,
      printers: Number(payload.printers) || 0,
      is_active: payload.status === "Online",
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kitchens"
        description="Configure kitchen stations and the printers that receive tickets."
      />
      <CrudTable
        initialRows={[]}
        rows={kitchens}
        columns={columns}
        fields={fields}
        searchKeys={["name", "station"]}
        searchPlaceholder="Search kitchens..."
        filter={{ key: "status", label: "All statuses", options: statusOptions }}
        addLabel="Add kitchen"
        itemName="kitchen"
        idPrefix="KIT"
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
