"use client";

import { useMemo } from "react";
import { Monitor, Wifi, WifiOff } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { formatDateTime } from "@/lib/format";

type DeviceStatus = "Online" | "Offline";

type Device = {
  id: string;
  name: string;
  location: string;
  orientation: "Landscape" | "Portrait";
  status: DeviceStatus;
  lastSeen: string;
};

type DeviceRow = {
  id: string;
  name: string;
  location: string | null;
  orientation: string | null;
  is_online: boolean;
  last_seen_at: string | null;
};

const orientationOptions = ["Landscape", "Portrait"];
const statusOptions: DeviceStatus[] = ["Online", "Offline"];

const columns: Column<Device>[] = [
  {
    key: "name",
    header: "Device",
    render: (row) => (
      <div className="flex items-center gap-2">
        <span className="rounded-lg bg-primary-light p-1.5 text-primary">
          <Monitor className="h-4 w-4" />
        </span>
        <span className="font-medium text-foreground">{row.name}</span>
      </div>
    ),
  },
  {
    key: "location",
    header: "Location",
    render: (row) => row.location,
  },
  {
    key: "orientation",
    header: "Orientation",
    render: (row) => <Badge tone="neutral">{row.orientation}</Badge>,
  },
  {
    key: "status",
    header: "Status",
    render: (row) => (
      <Badge tone={row.status === "Online" ? "success" : "danger"}>
        <span className="flex items-center gap-1">
          {row.status === "Online" ? (
            <Wifi className="h-3 w-3" />
          ) : (
            <WifiOff className="h-3 w-3" />
          )}
          {row.status}
        </span>
      </Badge>
    ),
  },
  {
    key: "lastSeen",
    header: "Last seen",
    render: (row) => formatDateTime(row.lastSeen),
  },
];

const fields: CrudField<Device>[] = [
  { key: "name", label: "Device name", span: 2, placeholder: "e.g. Lobby Screen" },
  { key: "location", label: "Location", span: 2, placeholder: "e.g. Ground Floor · Reception" },
  { key: "orientation", label: "Orientation", type: "select", options: orientationOptions },
  { key: "status", label: "Status", type: "select", options: statusOptions },
  {
    key: "lastSeen",
    label: "Last seen",
    span: 2,
    placeholder: "2026-12-20T13:42:00",
    hint: "ISO date-time, e.g. 2026-12-20T13:42:00",
  },
];

export default function DevicesPage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<DeviceRow>(
    "signage_devices",
    {
      restaurantId,
      businessId: activeBusinessId,
      orderBy: { column: "created_at" },
    },
  );

  const devices = useMemo<Device[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        location: row.location ?? "",
        orientation: row.orientation === "portrait" ? "Portrait" : "Landscape",
        status: row.is_online ? "Online" : "Offline",
        lastSeen: row.last_seen_at ?? "",
      })),
    [rows],
  );

  function toFields(payload: Record<string, unknown>) {
    const lastSeen = String(payload.lastSeen ?? "");
    return {
      name: String(payload.name ?? ""),
      location: String(payload.location ?? ""),
      orientation: payload.orientation === "Portrait" ? "portrait" : "landscape",
      is_online: payload.status === "Online",
      last_seen_at: lastSeen ? new Date(lastSeen).toISOString() : null,
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Devices"
        description="Screens paired to your signage network."
      />

      <CrudTable
        initialRows={[]}
        rows={devices}
        columns={columns}
        fields={fields}
        searchKeys={["name", "location"]}
        searchPlaceholder="Search devices..."
        filter={{
          key: "status",
          label: "All statuses",
          options: statusOptions,
        }}
        addLabel="Pair device"
        itemName="device"
        idPrefix="DV"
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
