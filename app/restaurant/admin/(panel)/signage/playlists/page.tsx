"use client";

import { useMemo } from "react";
import { ListVideo } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";

type Playlist = {
  id: string;
  name: string;
  isActive: boolean;
};

type PlaylistRow = {
  id: string;
  name: string;
  is_active: boolean;
};

const columns: Column<Playlist>[] = [
  {
    key: "name",
    header: "Playlist",
    render: (row) => (
      <div className="flex items-center gap-2">
        <span className="rounded-lg bg-primary-light p-1.5 text-primary">
          <ListVideo className="h-4 w-4" />
        </span>
        <span className="font-medium text-foreground">{row.name}</span>
      </div>
    ),
  },
  {
    key: "isActive",
    header: "Status",
    render: (row) => (
      <Badge tone={row.isActive ? "success" : "neutral"}>
        {row.isActive ? "Active" : "Inactive"}
      </Badge>
    ),
  },
];

const fields: CrudField<Playlist>[] = [
  { key: "name", label: "Playlist name", span: 2, placeholder: "e.g. All-Day Menu" },
  {
    key: "isActive",
    label: "Active",
    type: "checkbox",
    span: 2,
    placeholder: "Play this playlist on rotation",
  },
];

export default function PlaylistsPage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<PlaylistRow>(
    "signage_playlists",
    {
      restaurantId,
      businessId: activeBusinessId,
      orderBy: { column: "created_at", ascending: false },
    },
  );

  const playlists = useMemo<Playlist[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        isActive: row.is_active,
      })),
    [rows],
  );

  function toFields(payload: Record<string, unknown>) {
    return {
      name: String(payload.name ?? ""),
      is_active: Boolean(payload.isActive),
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Playlists"
        description="Curated sequences of content shown on your screens."
      />

      <CrudTable
        initialRows={[]}
        rows={playlists}
        columns={columns}
        fields={fields}
        searchKeys={["name"]}
        searchPlaceholder="Search playlists..."
        addLabel="New playlist"
        itemName="playlist"
        idPrefix="PL"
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
