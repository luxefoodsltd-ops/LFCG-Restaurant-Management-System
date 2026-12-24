"use client";

import { useMemo, useRef, useState } from "react";
import {
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Field } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { createClient } from "@/lib/supabase/client";

type MenuImageRow = {
  id: string;
  title: string;
  image_url: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
};

const BUCKET = "menu-images";
const PUBLIC_MARKER = `/storage/v1/object/public/${BUCKET}/`;

export default function MenuImagesPage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const supabase = useMemo(() => createClient(), []);

  const { rows, insert, update, remove, loading } =
    useSupabaseTable<MenuImageRow>("menu_images", {
      restaurantId,
      businessId: activeBusinessId,
      orderBy: { column: "sort_order" },
    });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MenuImageRow | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const nextOrder = useMemo(
    () => rows.reduce((max, row) => Math.max(max, row.sort_order), 0) + 1,
    [rows],
  );

  function resetForm() {
    setTitle("");
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function onFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    if (!file.type.startsWith("image/")) {
      toast("Please choose an image file.", "danger");
      event.target.value = "";
      setPreviewUrl(null);
      return;
    }
    setPreviewUrl(URL.createObjectURL(file));
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ""));
    }
  }

  async function upload() {
    if (!restaurantId) {
      toast("No restaurant context — please sign in again.", "danger");
      return;
    }
    const file = fileInputRef.current?.files?.[0];
    if (!file) {
      toast("Choose an image to upload first.", "danger");
      return;
    }
    if (!title.trim()) {
      toast("Give the menu sheet a name.", "danger");
      return;
    }

    setUploading(true);
    const safeName = file.name.replace(/[^a-zA-Z0-9.]+/g, "_");
    const path = `${restaurantId}/${Date.now()}-${safeName}`;

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(path, file, { cacheControl: "3600", upsert: false });

    if (uploadError) {
      setUploading(false);
      toast(uploadError.message, "danger");
      return;
    }

    const { data: publicUrl } = supabase.storage.from(BUCKET).getPublicUrl(path);

    const { error } = await insert({
      restaurant_id: restaurantId,
      business_id: activeBusinessId ?? null,
      title: title.trim(),
      image_url: publicUrl.publicUrl,
      sort_order: nextOrder,
      is_active: true,
    });

    setUploading(false);

    if (error) {
      toast(error, "danger");
      return;
    }
    toast("Menu sheet uploaded.", "success");
    resetForm();
  }

  async function toggleActive(row: MenuImageRow) {
    setBusyId(row.id);
    const { error } = await update(row.id, { is_active: !row.is_active });
    setBusyId(null);
    if (error) {
      toast(error, "danger");
      return;
    }
    toast(row.is_active ? "Hidden from guests." : "Now visible to guests.", "success");
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    const url = deleteTarget.image_url;
    if (url.includes(PUBLIC_MARKER)) {
      const path = decodeURIComponent(url.split(PUBLIC_MARKER)[1] ?? "");
      if (path) {
        await supabase.storage.from(BUCKET).remove([path]);
      }
    }
    const { error } = await remove(deleteTarget.id);
    setBusyId(null);
    setDeleteTarget(null);
    if (error) {
      toast(error, "danger");
      return;
    }
    toast("Menu sheet deleted.", "success");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Menu Images"
        description="Upload your printed menu sheets. Guests can view and download every active sheet from the online menu."
      />

      <Card className="p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Menu sheet name">
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Full Menu — November"
            />
          </Field>
          <Field label="Image file">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={onFileChange}
              className="block w-full text-sm text-muted file:mr-3 file:rounded-lg file:border-0 file:bg-primary-light file:px-3 file:py-2 file:text-sm file:font-medium file:text-primary hover:file:brightness-95"
            />
          </Field>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button onClick={upload} disabled={uploading}>
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UploadCloud className="h-4 w-4" />
            )}
            {uploading ? "Uploading…" : "Upload menu sheet"}
          </Button>
          <Button variant="outline" onClick={resetForm} disabled={uploading}>
            Clear
          </Button>
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Preview"
              className="h-14 w-14 rounded-lg border border-border object-cover"
            />
          ) : null}
        </div>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border py-16 text-center">
          <ImageIcon className="h-6 w-6 text-muted" />
          <p className="text-sm font-medium text-foreground">No menu sheets yet</p>
          <p className="max-w-sm text-xs text-muted">
            Upload an image (JPG or PNG) of your menu. Active sheets appear on the
            guest menu page where customers can download them.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((row) => (
            <Card key={row.id} className="overflow-hidden">
              <div className="relative aspect-3/4 w-full bg-background">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={row.image_url}
                  alt={row.title}
                  className="h-full w-full object-cover"
                />
                <div className="absolute left-3 top-3">
                  <Badge tone={row.is_active ? "success" : "neutral"}>
                    {row.is_active ? "Visible to guests" : "Hidden"}
                  </Badge>
                </div>
              </div>
              <div className="space-y-3 p-4">
                <div>
                  <p className="truncate font-medium text-foreground">{row.title}</p>
                  <p className="text-xs text-muted">Position #{row.sort_order}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    disabled={busyId === row.id}
                    onClick={() => void toggleActive(row)}
                  >
                    {row.is_active ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        Hide
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        Activate
                      </>
                    )}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={busyId === row.id}
                    onClick={() => setDeleteTarget(row)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete menu sheet"
        description={
          deleteTarget
            ? `"${deleteTarget.title}" will be removed and guests will no longer see it.`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => void confirmDelete()}
              disabled={busyId === deleteTarget?.id}
            >
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          This removes the sheet from the guest menu and deletes the uploaded file.
        </p>
      </Modal>
    </div>
  );
}
