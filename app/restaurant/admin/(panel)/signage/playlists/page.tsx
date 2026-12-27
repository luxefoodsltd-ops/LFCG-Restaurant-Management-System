"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Film, Image as ImageIcon, ListVideo, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/input";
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

type ContentRow = {
  id: string;
  name: string;
  media_type: string | null;
  url: string | null;
  duration_seconds: number | null;
};

type ItemRow = {
  id: string;
  playlist_id: string;
  content_id: string | null;
  sort_order: number | null;
};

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

  const { rows: contentRows } = useSupabaseTable<ContentRow>("signage_content", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "created_at", ascending: false },
  });

  const {
    rows: itemRows,
    insert: insertItem,
    update: updateItem,
    remove: removeItem,
  } = useSupabaseTable<ItemRow>("signage_playlist_items", {
    restaurantId,
    businessId: activeBusinessId,
  });

  const playlists = useMemo<Playlist[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        isActive: row.is_active,
      })),
    [rows],
  );

  const contentById = useMemo(
    () => new Map(contentRows.map((row) => [row.id, row])),
    [contentRows],
  );

  const itemsByPlaylist = useMemo(() => {
    const map = new Map<string, ItemRow[]>();
    for (const item of itemRows) {
      const list = map.get(item.playlist_id) ?? [];
      list.push(item);
      map.set(item.playlist_id, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    }
    return map;
  }, [itemRows]);

  const [managing, setManaging] = useState<Playlist | null>(null);
  const [selectedContentId, setSelectedContentId] = useState("");
  const [busy, setBusy] = useState(false);

  const managingItems = managing ? (itemsByPlaylist.get(managing.id) ?? []) : [];
  const usedContentIds = new Set(
    managingItems.map((item) => item.content_id).filter(Boolean) as string[],
  );
  const availableContent = contentRows.filter((row) => !usedContentIds.has(row.id));

  function toFields(payload: Record<string, unknown>) {
    return {
      name: String(payload.name ?? ""),
      is_active: Boolean(payload.isActive),
    };
  }

  const tableColumns: Column<Playlist>[] = [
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
    {
      key: "items",
      header: "Content",
      render: (row) => (
        <span className="text-sm text-muted">
          {(itemsByPlaylist.get(row.id)?.length ?? 0) || 0} item
          {(itemsByPlaylist.get(row.id)?.length ?? 0) === 1 ? "" : "s"}
        </span>
      ),
    },
    {
      key: "manage",
      header: "",
      className: "text-right",
      render: (row) => (
        <Button variant="outline" size="sm" onClick={() => setManaging(row)}>
          Manage items
        </Button>
      ),
    },
  ];

  async function handleAddItem() {
    if (!managing || !selectedContentId) return;
    setBusy(true);
    const { error } = await insertItem({
      restaurant_id: restaurantId,
      business_id: activeBusinessId ?? null,
      playlist_id: managing.id,
      content_id: selectedContentId,
      sort_order: managingItems.length,
    });
    setBusy(false);
    if (error) {
      toast(error, "danger");
      return;
    }
    setSelectedContentId("");
  }

  async function moveItem(item: ItemRow, direction: -1 | 1) {
    if (!managing) return;
    const list = itemsByPlaylist.get(managing.id) ?? [];
    const index = list.findIndex((row) => row.id === item.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= list.length) return;

    const reordered = [...list];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];

    for (let i = 0; i < reordered.length; i += 1) {
      if ((reordered[i].sort_order ?? 0) !== i) {
        // eslint-disable-next-line no-await-in-loop
        await updateItem(reordered[i].id, { sort_order: i });
      }
    }
  }

  async function handleRemoveItem(item: ItemRow) {
    const { error } = await removeItem(item.id);
    if (error) toast(error, "danger");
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
        columns={tableColumns}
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

      <Modal
        open={Boolean(managing)}
        onClose={() => setManaging(null)}
        title={managing ? `Items in “${managing.name}”` : "Playlist items"}
        description="Add content and arrange the order it plays."
        footer={
          <Button variant="outline" onClick={() => setManaging(null)}>
            Done
          </Button>
        }
      >
        {managing ? (
          <div className="space-y-4">
            {managingItems.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-background px-4 py-6 text-center text-sm text-muted">
                No content yet. Add items from your content library below.
              </p>
            ) : (
              <ul className="space-y-2">
                {managingItems.map((item, index) => {
                  const content = item.content_id
                    ? contentById.get(item.content_id)
                    : undefined;
                  const isVideo = content?.media_type === "video";
                  return (
                    <li
                      key={item.id}
                      className="flex items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2"
                    >
                      <span className="flex h-9 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-primary-light text-primary">
                        {content?.url && !isVideo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={content.url}
                            alt={content.name}
                            className="h-full w-full object-cover"
                          />
                        ) : isVideo ? (
                          <Film className="h-4 w-4" />
                        ) : (
                          <ImageIcon className="h-4 w-4" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                        {content?.name ?? "Removed content"}
                      </span>
                      <span className="text-xs text-muted">{index + 1}</span>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Move up"
                          disabled={index === 0}
                          onClick={() => moveItem(item, -1)}
                        >
                          <ArrowUp className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Move down"
                          disabled={index === managingItems.length - 1}
                          onClick={() => moveItem(item, 1)}
                        >
                          <ArrowDown className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Remove"
                          className="text-danger hover:bg-red-50"
                          onClick={() => handleRemoveItem(item)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="flex items-end gap-2 border-t border-border pt-4">
              <div className="min-w-0 flex-1">
                <label className="mb-1.5 block text-xs font-medium text-foreground">
                  Add content
                </label>
                <Select
                  value={selectedContentId}
                  onChange={(event) => setSelectedContentId(event.target.value)}
                  disabled={availableContent.length === 0}
                >
                  <option value="">
                    {availableContent.length === 0
                      ? contentRows.length === 0
                        ? "No content — upload it first"
                        : "All content added"
                      : "Choose content…"}
                  </option>
                  {availableContent.map((content) => (
                    <option key={content.id} value={content.id}>
                      {content.name}
                    </option>
                  ))}
                </Select>
              </div>
              <Button
                disabled={!selectedContentId || busy}
                onClick={handleAddItem}
              >
                Add
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
