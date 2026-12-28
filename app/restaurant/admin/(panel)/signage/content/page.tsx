"use client";

import { useMemo } from "react";
import { ImageIcon, Film } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { CardBody } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { createClient } from "@/lib/supabase/client";
import { uploadPublicFile, MAX_MEDIA_BYTES } from "@/lib/supabase/storage";
import { cn } from "@/lib/utils";

type MediaType = "Image" | "Video";

type Media = {
  id: string;
  name: string;
  mediaType: MediaType;
  url: string;
  duration: number;
};

type MediaRow = {
  id: string;
  name: string;
  media_type: string | null;
  url: string | null;
  duration_seconds: number | null;
};

const mediaTypeOptions: MediaType[] = ["Image", "Video"];

const columns: Column<Media>[] = [
  {
    key: "name",
    header: "Content",
    render: (row) => (
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-primary-light text-primary">
          {row.url && row.mediaType === "Image" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={row.url} alt={row.name} className="h-full w-full object-cover" />
          ) : row.mediaType === "Video" ? (
            <Film className="h-5 w-5" />
          ) : (
            <ImageIcon className="h-5 w-5" />
          )}
        </span>
        <span className="font-medium text-foreground">{row.name}</span>
      </div>
    ),
  },
  {
    key: "mediaType",
    header: "Type",
    render: (row) => (
      <Badge tone={row.mediaType === "Video" ? "info" : "neutral"}>
        {row.mediaType}
      </Badge>
    ),
  },
  {
    key: "duration",
    header: "Duration",
    render: (row) => `${row.duration}s`,
  },
];

const fields: CrudField<Media>[] = [
  { key: "name", label: "Title", span: 2, placeholder: "e.g. Breakfast Menu — Screen Board" },
  { key: "mediaType", label: "Media type", type: "select", options: mediaTypeOptions },
  { key: "duration", label: "Duration (seconds)", type: "number", step: "1", placeholder: "10" },
  {
    key: "url",
    label: "Media",
    type: "image",
    span: 2,
    optional: true,
    accept: "image/*,video/*",
    placeholder: "https://…/banner.jpg",
    hint: "Upload an image or video, or paste a URL (images or video files).",
  },
];

export default function SignageContentPage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const supabase = useMemo(() => createClient(), []);

  const { rows, insert, update, remove } = useSupabaseTable<MediaRow>(
    "signage_content",
    {
      restaurantId,
      businessId: activeBusinessId,
      orderBy: { column: "created_at", ascending: false },
    },
  );

  const items = useMemo<Media[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        mediaType: row.media_type === "video" ? "Video" : "Image",
        url: row.url ?? "",
        duration: row.duration_seconds ?? 10,
      })),
    [rows],
  );

  function toFields(payload: Record<string, unknown>) {
    return {
      name: String(payload.name ?? ""),
      media_type: payload.mediaType === "Video" ? "video" : "image",
      url: String(payload.url ?? "") || null,
      duration_seconds: Number(payload.duration) > 0 ? Number(payload.duration) : 10,
    };
  }

  async function handleUpload(file: File) {
    return uploadPublicFile(supabase, file, {
      bucket: "branding",
      folder: restaurantId ?? "shared",
      prefix: "signage",
      maxBytes: MAX_MEDIA_BYTES,
      allowedPrefixes: ["image/", "video/"],
      kindLabel: "media (image or video)",
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Signage Content"
        description="Media library for menu screens and guest displays."
      />

      <CrudTable
        initialRows={[]}
        rows={items}
        columns={columns}
        fields={fields}
        searchKeys={["name"]}
        searchPlaceholder="Search content..."
        filter={{ key: "mediaType", label: "All types", options: mediaTypeOptions }}
        addLabel="Upload content"
        itemName="content"
        idPrefix="MC"
        onUploadImage={handleUpload}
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

      {items.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((item) => (
            <div
              key={item.id}
              className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm"
            >
              <div className="flex h-32 items-center justify-center bg-gradient-to-br from-primary-light to-background">
                {item.url && item.mediaType === "Image" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.url} alt={item.name} className="h-full w-full object-cover" />
                ) : (
                  <span className={cn(item.mediaType === "Video" ? "text-info" : "text-primary")}>
                    {item.mediaType === "Image" ? (
                      <ImageIcon className="h-9 w-9" />
                    ) : (
                      <Film className="h-9 w-9" />
                    )}
                  </span>
                )}
              </div>
              <CardBody className="space-y-1.5">
                <p className="truncate text-sm font-medium text-foreground">{item.name}</p>
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>{item.mediaType}</span>
                  <span>{item.duration}s</span>
                </div>
              </CardBody>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
