"use client";

import { useMemo } from "react";
import { FolderTree } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";

type Category = {
  id: string;
  name: string;
  itemCount: number;
  order: number;
  status: "Active" | "Hidden";
};

type CategoryRow = {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
};

type MenuItemRow = { id: string; category_id: string | null };

const columns: Column<Category>[] = [
  {
    key: "order",
    header: "Order",
    className: "w-20",
    render: (row) => <Badge tone="neutral">#{row.order}</Badge>,
  },
  {
    key: "name",
    header: "Category",
    render: (row) => (
      <div>
        <p className="font-medium text-foreground">{row.name}</p>
      </div>
    ),
  },
  {
    key: "items",
    header: "Items",
    render: (row) => <span>{row.itemCount} items</span>,
  },
  {
    key: "status",
    header: "Status",
    render: (row) => (
      <Badge tone={row.status === "Active" ? "success" : "neutral"}>
        {row.status}
      </Badge>
    ),
  },
];

const fields: CrudField<Category>[] = [
  {
    key: "name",
    label: "Category name",
    span: 2,
    placeholder: "e.g. Rice Dishes",
  },
  { key: "order", label: "Display order", type: "number" },
  {
    key: "status",
    label: "Status",
    type: "select",
    options: ["Active", "Hidden"],
  },
];

export default function CategoriesPage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<CategoryRow>(
    "categories",
    { restaurantId, businessId: activeBusinessId, orderBy: { column: "sort_order" } },
  );
  const { rows: menuRows } = useSupabaseTable<MenuItemRow>("menu_items", {
    restaurantId,
    businessId: activeBusinessId,
    select: "id, category_id",
  });

  const categories = useMemo<Category[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        itemCount: menuRows.filter((item) => item.category_id === row.id).length,
        order: row.sort_order,
        status: row.is_active ? "Active" : "Hidden",
      })),
    [rows, menuRows],
  );

  function toFields(payload: Record<string, unknown>) {
    return {
      name: String(payload.name ?? ""),
      sort_order: Number(payload.order) || 0,
      is_active: payload.status === "Active",
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categories"
        description="Organise your menu into categories and control the order guests see them."
      />

      <CrudTable
        initialRows={[]}
        rows={categories}
        columns={columns}
        fields={fields}
        searchKeys={["name"]}
        searchPlaceholder="Search categories..."
        addLabel="Add category"
        itemName="category"
        idPrefix="CAT"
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
        empty={
          <div className="flex flex-col items-center gap-1 py-6 text-center">
            <FolderTree className="h-5 w-5 text-muted" />
            <p className="text-sm font-medium text-foreground">No categories</p>
            <p className="text-xs text-muted">
              Add a category to start organising your menu.
            </p>
          </div>
        }
      />
    </div>
  );
}
