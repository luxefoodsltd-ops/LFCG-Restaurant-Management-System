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
import { createClient } from "@/lib/supabase/client";
import { uploadPublicImage } from "@/lib/supabase/storage";
import { BUSINESS_TYPES, businessTypeLabel } from "@/lib/types";

type BusinessItem = {
  id: string;
  name: string;
  type: string;
  address: string;
  phone: string;
  logoUrl: string;
  coverUrl: string;
  openingHours: string;
  slug: string;
  status: "Active" | "Inactive";
};

type BusinessRow = {
  id: string;
  name: string;
  type: string;
  address: string | null;
  phone: string | null;
  logo_url: string | null;
  cover_url: string | null;
  opening_hours: string | null;
  slug: string | null;
  is_active: boolean;
};

const statusOptions = ["Active", "Inactive"];
const typeLabels = BUSINESS_TYPES.map((item) => item.label);

const columns: Column<BusinessItem>[] = [
  {
    key: "name",
    header: "Business",
    render: (row) => (
      <div className="flex items-center gap-3">
        {row.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={row.logoUrl}
            alt={`${row.name} logo`}
            className="h-9 w-9 shrink-0 rounded-lg border border-border object-cover"
          />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-background text-muted">
            <Building2 className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0">
          <span className="block truncate font-medium text-foreground">{row.name}</span>
          <span className="block text-xs text-muted">{row.type}</span>
        </div>
      </div>
    ),
  },
  {
    key: "slug",
    header: "Ordering link",
    render: (row) => (
      <span className="font-mono text-xs text-muted">
        {row.slug ? `/order/${row.slug}` : "—"}
      </span>
    ),
  },
  {
    key: "openingHours",
    header: "Hours",
    render: (row) => (
      <span className="text-xs text-muted">{row.openingHours || "—"}</span>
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

const fields: CrudField<BusinessItem>[] = [
  { key: "name", label: "Business name", span: 2, placeholder: "e.g. Lumley Restaurant" },
  { key: "type", label: "Business type", type: "select", options: typeLabels },
  { key: "status", label: "Status", type: "select", options: statusOptions },
  {
    key: "phone",
    label: "Phone",
    optional: true,
    placeholder: "+232 XX XXX XXX",
  },
  {
    key: "address",
    label: "Address",
    span: 2,
    optional: true,
    placeholder: "Street address, city",
  },
  {
    key: "logoUrl",
    label: "Logo",
    type: "image",
    span: 2,
    optional: true,
    placeholder: "https://…/logo.png",
    hint: "Shown in the header and on printed receipts for this business. Upload a PNG or JPG (up to 5 MB) or paste a URL.",
  },
  {
    key: "coverUrl",
    label: "Cover image",
    type: "image",
    span: 2,
    optional: true,
    placeholder: "https://…/cover.jpg",
    hint: "The wide banner shown at the top of this business's guest ordering page.",
  },
  {
    key: "slug",
    label: "Ordering slug",
    span: 2,
    optional: true,
    placeholder: "e.g. lumley-restaurant",
    hint: "Guest link: /order/<slug>. Leave blank to generate one from the name.",
  },
  {
    key: "openingHours",
    label: "Opening hours",
    span: 2,
    optional: true,
    placeholder: "Mon–Sat 9:00–22:00",
    hint: "A short line shown to guests on the ordering page.",
  },
];

function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function BusinessesSettingsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { canSwitch, refresh: refreshActiveBusiness } = useActiveBusiness();
  const supabase = useMemo(() => createClient(), []);

  const { rows, insert, update, remove } = useSupabaseTable<BusinessRow>("businesses", {
    restaurantId,
    orderBy: { column: "sort_order" },
  });

  const businesses = useMemo<BusinessItem[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        type: businessTypeLabel(row.type),
        address: row.address ?? "",
        phone: row.phone ?? "",
        logoUrl: row.logo_url ?? "",
        coverUrl: row.cover_url ?? "",
        openingHours: row.opening_hours ?? "",
        slug: row.slug ?? "",
        status: row.is_active ? "Active" : "Inactive",
      })),
    [rows],
  );

  function toFields(payload: Record<string, unknown>) {
    const typeLabel = String(payload.type ?? "");
    const type = BUSINESS_TYPES.find((item) => item.label === typeLabel)?.value ?? "restaurant";
    const name = String(payload.name ?? "");
    const rawSlug = String(payload.slug ?? "").trim();
    return {
      name,
      type,
      address: String(payload.address ?? "") || null,
      phone: String(payload.phone ?? "") || null,
      logo_url: String(payload.logoUrl ?? "").trim() || null,
      cover_url: String(payload.coverUrl ?? "").trim() || null,
      opening_hours: String(payload.openingHours ?? "").trim() || null,
      slug: rawSlug ? slugify(rawSlug) : slugify(name) || null,
      is_active: payload.status === "Active",
    };
  }

  async function handleUpload(file: File, field: CrudField<BusinessItem>) {
    if (!restaurantId) {
      throw new Error("No restaurant context — please sign in again.");
    }
    const prefix = field.key === "coverUrl" ? "cover" : "logo";
    return uploadPublicImage(supabase, file, {
      bucket: "branding",
      folder: restaurantId,
      prefix,
    });
  }

  // Only cross-business (Owner/Admin) roles manage units. A user scoped to a
  // single business must not see or edit the other businesses.
  if (!canSwitch) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Businesses"
          description="Run multiple businesses from one account."
        />
        <div className="flex min-h-[40vh] items-center justify-center">
          <div className="max-w-md rounded-2xl border border-border bg-surface p-8 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
              <Building2 className="h-6 w-6" />
            </span>
            <h2 className="mt-4 text-lg font-semibold text-foreground">
              Restricted
            </h2>
            <p className="mt-1 text-sm text-muted">
              Your account is limited to a single business. Managing other
              business units requires an administrator.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Businesses"
        description="Run multiple businesses from one account — a restaurant, a tricycle (food truck) or a kiosk — and switch between them from the header."
      />
      <CrudTable
        initialRows={[]}
        rows={businesses}
        columns={columns}
        fields={fields}
        searchKeys={["name", "address", "phone"]}
        searchPlaceholder="Search businesses..."
        filter={{ key: "status", label: "All statuses", options: statusOptions }}
        addLabel="Add business"
        itemName="business"
        idPrefix="BIZ"
        onUploadImage={handleUpload}
        onCreate={async (payload) => {
          const { error } = await insert({
            ...toFields(payload),
            restaurant_id: restaurantId,
          });
          if (error) toast(error, "danger");
          else refreshActiveBusiness();
        }}
        onUpdate={async (row, payload) => {
          const { error } = await update(row.id, toFields(payload));
          if (error) toast(error, "danger");
          else refreshActiveBusiness();
        }}
        onDelete={async (row) => {
          const { error } = await remove(row.id);
          if (error) toast(error, "danger");
          else refreshActiveBusiness();
        }}
      />
    </div>
  );
}
