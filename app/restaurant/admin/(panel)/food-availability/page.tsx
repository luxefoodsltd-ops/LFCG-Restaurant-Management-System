"use client";

import { useMemo, useState } from "react";
import { Search, PackageCheck } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/ui/data-table";
import { formatCurrency } from "@/lib/format";
import { useToast } from "@/components/providers/toast-provider";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";

type MenuRow = {
  id: string;
  name: string;
  category_id: string | null;
  price: number | string;
  is_available: boolean;
};

type CategoryRow = { id: string; name: string };

type AvailabilityRow = {
  id: string;
  name: string;
  category: string;
  price: number;
  inStock: boolean;
};

export default function FoodAvailabilityPage() {
  const { toast } = useToast();
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All statuses");

  const { rows: menuItems, loading, update } = useSupabaseTable<MenuRow>(
    "menu_items",
    { restaurantId, businessId: activeBusinessId, orderBy: { column: "name" } },
  );
  const { rows: categories } = useSupabaseTable<CategoryRow>("categories", {
    restaurantId,
    businessId: activeBusinessId,
  });

  const rows = useMemo<AvailabilityRow[]>(() => {
    const names = new Map(categories.map((row) => [row.id, row.name]));
    return menuItems.map((item) => ({
      id: item.id,
      name: item.name,
      category: (item.category_id ? names.get(item.category_id) : null) ?? "Uncategorised",
      price: typeof item.price === "string" ? Number(item.price) : item.price,
      inStock: item.is_available !== false,
    }));
  }, [menuItems, categories]);

  const filtered = rows.filter((row) => {
    const needle = query.trim().toLowerCase();
    const matchesQuery =
      !needle ||
      row.name.toLowerCase().includes(needle) ||
      row.category.toLowerCase().includes(needle);
    const matchesStatus =
      status === "All statuses" ||
      (status === "In stock" ? row.inStock : !row.inStock);
    return matchesQuery && matchesStatus;
  });

  async function toggle(row: AvailabilityRow) {
    const { error } = await update(row.id, { is_available: !row.inStock });
    if (error) {
      toast(error, "danger");
      return;
    }
    toast(
      row.inStock
        ? `${row.name} marked out of stock.`
        : `${row.name} marked in stock.`,
      row.inStock ? "danger" : "success",
    );
  }

  async function markAllInStock() {
    const outOfStock = menuItems.filter((item) => item.is_available === false);
    if (outOfStock.length === 0) {
      toast("All items are already in stock.");
      return;
    }
    for (const item of outOfStock) {
      await update(item.id, { is_available: true });
    }
    toast("All items marked in stock.");
  }

  const columns: Column<AvailabilityRow>[] = [
    {
      key: "name",
      header: "Item",
      render: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.name}</p>
          <p className="text-xs text-muted">{row.category}</p>
        </div>
      ),
    },
    {
      key: "price",
      header: "Price",
      render: (row) => (
        <span className="font-medium text-foreground">
          {formatCurrency(row.price)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <Badge tone={row.inStock ? "success" : "danger"}>
          {row.inStock ? "In stock" : "Out of stock"}
        </Badge>
      ),
    },
    {
      key: "action",
      header: "",
      className: "text-right",
      render: (row) =>
        row.inStock ? (
          <Button variant="outline" size="sm" onClick={() => toggle(row)}>
            Mark out of stock
          </Button>
        ) : (
          <Button variant="primary" size="sm" onClick={() => toggle(row)}>
            Mark in stock
          </Button>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Food Availability"
        description="Quickly toggle dishes in or out of stock as the kitchen runs out during service. Out-of-stock items cannot be ordered in the POS or by guests."
        actions={
          <Button variant="outline" onClick={markAllInStock}>
            <PackageCheck className="h-4 w-4" />
            Mark all in stock
          </Button>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative sm:max-w-xs sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search items..."
              className="pl-9"
            />
          </div>
          <Select
            className="sm:w-44"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option>All statuses</option>
            <option>In stock</option>
            <option>Out of stock</option>
          </Select>
        </div>
        <DataTable
          columns={columns}
          rows={filtered}
          getRowKey={(row) => row.id}
          empty={
            <div className="py-6 text-center text-sm text-muted">
              {loading ? "Loading menu items…" : "No menu items found."}
            </div>
          }
        />
      </Card>
    </div>
  );
}
