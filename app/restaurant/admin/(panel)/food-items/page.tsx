"use client";

import { useMemo } from "react";
import { UtensilsCrossed } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField, type CrudOption } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { createClient } from "@/lib/supabase/client";
import { uploadPublicImage } from "@/lib/supabase/storage";
import { formatCurrency } from "@/lib/format";

type FoodItem = {
  id: string;
  name: string;
  category: string;
  price: number;
  available: boolean;
  requiresSide: boolean;
  deliveryBowl: boolean;
  imageUrl: string;
  /** Sellable variants (e.g. Fish / Chicken) each with its own price. */
  options: CrudOption[];
};

type MenuItemRow = {
  id: string;
  name: string;
  category_id: string | null;
  price: number | string;
  is_available: boolean;
  requires_side: boolean;
  delivery_bowl: boolean;
  image_url: string | null;
};

type MenuOptionRow = {
  id: string;
  menu_item_id: string;
  name: string;
  price: number | string;
  sort_order: number;
};

type CategoryRow = {
  id: string;
  name: string;
  sort_order: number;
};

const columns: Column<FoodItem>[] = [
  {
    key: "name",
    header: "Item",
    render: (row) => (
      <div className="flex items-center gap-3">
        {row.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={row.imageUrl}
            alt={row.name}
            className="h-9 w-9 shrink-0 rounded-lg border border-border object-cover"
          />
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-background text-muted">
            <UtensilsCrossed className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate font-medium text-foreground">{row.name}</p>
          <p className="text-xs text-muted">{row.id.slice(0, 8)}</p>
        </div>
      </div>
    ),
  },
  {
    key: "category",
    header: "Category",
    render: (row) => <Badge tone="neutral">{row.category}</Badge>,
  },
  {
    key: "price",
    header: "Price",
    render: (row) => (
      <div className="space-y-1">
        <span className="font-medium text-foreground">
          {formatCurrency(row.price)}
        </span>
        {row.options.length ? (
          <p className="text-xs text-muted">Baseline (options override)</p>
        ) : null}
      </div>
    ),
  },
  {
    key: "options",
    header: "Options",
    render: (row) =>
      row.options.length ? (
        <div className="flex flex-wrap gap-1">
          {row.options.map((option, index) => (
            <Badge key={`${option.name}-${index}`} tone="info">
              {option.name} · {formatCurrency(Number(option.price) || 0)}
            </Badge>
          ))}
        </div>
      ) : (
        <Badge tone="neutral">Single price</Badge>
      ),
  },
  {
    key: "requiresSide",
    header: "Side",
    render: (row) => (
      <Badge tone={row.requiresSide ? "info" : "neutral"}>
        {row.requiresSide ? "Requires a side" : "—"}
      </Badge>
    ),
  },
  {
    key: "deliveryBowl",
    header: "Bowl",
    render: (row) => (
      <Badge tone={row.deliveryBowl ? "info" : "neutral"}>
        {row.deliveryBowl ? "Delivery bowl" : "—"}
      </Badge>
    ),
  },
  {
    key: "availability",
    header: "Availability",
    render: (row) => (
      <Badge tone={row.available ? "success" : "danger"}>
        {row.available ? "Available" : "Unavailable"}
      </Badge>
    ),
  },
];

export default function FoodItemsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const { toast } = useToast();
  const supabase = useMemo(() => createClient(), []);

  const { rows: menuRows, refresh: refreshMenu } =
    useSupabaseTable<MenuItemRow>("menu_items", {
      restaurantId,
      businessId: activeBusinessId,
      orderBy: { column: "name" },
    });
  const { rows: optionRows, refresh: refreshOptions } =
    useSupabaseTable<MenuOptionRow>("menu_item_options", {
      restaurantId,
      businessId: activeBusinessId,
      orderBy: { column: "sort_order" },
    });
  const { rows: categoryRows } = useSupabaseTable<CategoryRow>("categories", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "sort_order" },
  });

  const categoryOptions = useMemo(
    () => categoryRows.map((row) => row.name),
    [categoryRows],
  );

  const items = useMemo<FoodItem[]>(() => {
    const names = new Map(categoryRows.map((row) => [row.id, row.name]));
    const optionsByItem = new Map<string, MenuOptionRow[]>();
    for (const option of optionRows) {
      const list = optionsByItem.get(option.menu_item_id) ?? [];
      list.push(option);
      optionsByItem.set(option.menu_item_id, list);
    }
    return menuRows.map((row) => ({
      id: row.id,
      name: row.name,
      category: (row.category_id ? names.get(row.category_id) : null) ?? "Uncategorised",
      price: typeof row.price === "string" ? Number(row.price) : row.price,
      available: row.is_available,
      requiresSide: Boolean(row.requires_side),
      deliveryBowl: Boolean(row.delivery_bowl),
      imageUrl: row.image_url ?? "",
      options: (optionsByItem.get(row.id) ?? [])
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((option) => ({
          name: option.name,
          price: String(
            typeof option.price === "string" ? Number(option.price) : option.price,
          ),
        })),
    }));
  }, [menuRows, optionRows, categoryRows]);

  const fields: CrudField<FoodItem>[] = [
    {
      key: "name",
      label: "Item name",
      span: 2,
      placeholder: "e.g. Fried Rice",
    },
    {
      key: "category",
      label: "Category",
      type: "select",
      options: categoryOptions.length ? categoryOptions : ["Uncategorised"],
    },
    {
      key: "price",
      label: "Baseline price (SLE)",
      type: "number",
      step: "0.01",
      hint: "Used when the dish has no options.",
    },
    {
      key: "options",
      label: "Options",
      type: "options",
      span: 2,
      optional: true,
      hint: "Add variants with their own price (e.g. Fish / Chicken). Leave empty to sell at the baseline price.",
    },
    {
      key: "imageUrl",
      label: "Photo",
      type: "image",
      span: 2,
      optional: true,
      placeholder: "https://…/dish.jpg",
      hint: "Shown to customers on the guest menu and POS. Upload a square image (PNG or JPG) or paste a URL.",
    },
    {
      key: "available",
      label: "Availability",
      type: "checkbox",
      span: 2,
      placeholder: "Available for ordering",
    },
    {
      key: "requiresSide",
      label: "Side",
      type: "checkbox",
      span: 2,
      placeholder: "Requires a side (customer must choose one)",
    },
    {
      key: "deliveryBowl",
      label: "Delivery bowl",
      type: "checkbox",
      span: 2,
      placeholder: "Add the delivery bowl charge for takeaway orders",
    },
  ];

  function toFields(payload: Record<string, unknown>) {
    const categoryName = String(payload.category ?? "");
    const category = categoryRows.find((row) => row.name === categoryName);
    return {
      name: String(payload.name ?? ""),
      category_id: category?.id ?? null,
      price: Number(payload.price) || 0,
      image_url: String(payload.imageUrl ?? "").trim() || null,
      is_available: Boolean(payload.available),
      requires_side: Boolean(payload.requiresSide),
      delivery_bowl: Boolean(payload.deliveryBowl),
    };
  }

  // Replace the stored options for a dish with the rows captured in the form.
  async function syncOptions(menuItemId: string, input: unknown) {
    const rows = Array.isArray(input) ? (input as CrudOption[]) : [];
    const clean = rows
      .map((row, index) => ({
        name: String(row.name ?? "").trim(),
        price: Number(row.price) || 0,
        index,
      }))
      .filter((row) => row.name.length > 0);

    const { error: deleteError } = await supabase
      .from("menu_item_options")
      .delete()
      .eq("menu_item_id", menuItemId);
    if (deleteError) return deleteError.message;
    if (clean.length === 0) return null;

    const { error: insertError } = await supabase.from("menu_item_options").insert(
      clean.map((row) => ({
        restaurant_id: restaurantId,
        business_id: activeBusinessId ?? null,
        menu_item_id: menuItemId,
        name: row.name,
        price: row.price,
        sort_order: row.index,
        is_available: true,
      })),
    );
    return insertError?.message ?? null;
  }

  async function handleUpload(file: File) {
    if (!restaurantId) {
      throw new Error("No restaurant context — please sign in again.");
    }
    return uploadPublicImage(supabase, file, {
      bucket: "menu-images",
      folder: `${restaurantId}/items`,
      prefix: "item",
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Food Items"
        description="Manage every dish on your menu, its category, price, options and availability."
      />
      <CrudTable
        initialRows={[]}
        rows={items}
        columns={columns}
        fields={fields}
        searchKeys={["name"]}
        searchPlaceholder="Search food items..."
        filter={{
          key: "category",
          label: "All categories",
          options: categoryOptions,
        }}
        addLabel="Add item"
        itemName="food item"
        idPrefix="FI"
        allowDuplicate
        onUploadImage={handleUpload}
        onCreate={async (payload) => {
          if (!restaurantId) {
            toast("No restaurant context — please sign in again.", "danger");
            return;
          }
          const { data: created, error } = await supabase
            .from("menu_items")
            .insert({
              ...toFields(payload),
              restaurant_id: restaurantId,
              business_id: activeBusinessId ?? null,
            })
            .select("id")
            .single();
          if (error || !created) {
            toast(error?.message ?? "Could not add item.", "danger");
            return;
          }
          const optionsError = await syncOptions(created.id as string, payload.options);
          if (optionsError) toast(optionsError, "danger");
          await Promise.all([refreshMenu(), refreshOptions()]);
        }}
        onUpdate={async (row, payload) => {
          const { error } = await supabase
            .from("menu_items")
            .update(toFields(payload))
            .eq("id", row.id);
          if (error) {
            toast(error.message, "danger");
            return;
          }
          const optionsError = await syncOptions(row.id, payload.options);
          if (optionsError) toast(optionsError, "danger");
          await Promise.all([refreshMenu(), refreshOptions()]);
        }}
        onDelete={async (row) => {
          const { error } = await supabase
            .from("menu_items")
            .delete()
            .eq("id", row.id);
          if (error) {
            toast(error.message, "danger");
            return;
          }
          await Promise.all([refreshMenu(), refreshOptions()]);
        }}
        empty={
          <div className="flex flex-col items-center gap-1 py-6 text-center">
            <UtensilsCrossed className="h-5 w-5 text-muted" />
            <p className="text-sm font-medium text-foreground">No items found</p>
            <p className="text-xs text-muted">
              Add a dish to start building your menu.
            </p>
          </div>
        }
      />
    </div>
  );
}
