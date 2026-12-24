"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency } from "@/lib/format";

type RecipeRow = {
  id: string;
  name: string;
  menu_item_id: string | null;
  description: string | null;
  servings: number | string | null;
};

type RecipeItemRow = {
  id: string;
  recipe_id: string;
  ingredient_id: string | null;
  quantity: number | string;
};

type MenuItemRow = { id: string; name: string };
type IngredientRow = {
  id: string;
  name: string;
  unit: string;
  cost_per_unit: number | string;
};

type RecipeView = {
  id: string;
  name: string;
  menuItem: string;
  description: string;
  servings: number | null;
  cost: number;
  ingredients: { id: string; name: string; quantity: number; unit: string }[];
};

type Line = { key: string; ingredientId: string; quantity: string };

const NONE = "(None)";

function lineKey() {
  return Math.random().toString(36).slice(2, 9);
}

export default function RecipesPage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const supabase = useMemo(() => createClient(), []);

  const { rows, refresh: refreshRecipes } = useSupabaseTable<RecipeRow>("recipes", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "name" },
  });
  const { rows: itemRows, refresh: refreshItems } = useSupabaseTable<RecipeItemRow>(
    "recipe_items",
    { restaurantId, businessId: activeBusinessId },
  );
  const { rows: menuItemRows } = useSupabaseTable<MenuItemRow>("menu_items", {
    restaurantId,
    businessId: activeBusinessId,
    select: "id, name",
    orderBy: { column: "name" },
  });
  const { rows: ingredientRows } = useSupabaseTable<IngredientRow>("ingredients", {
    restaurantId,
    businessId: activeBusinessId,
    select: "id, name, unit, cost_per_unit",
    orderBy: { column: "name" },
  });

  const menuItemById = useMemo(
    () => new Map(menuItemRows.map((row) => [row.id, row.name])),
    [menuItemRows],
  );
  const ingredientById = useMemo(
    () => new Map(ingredientRows.map((row) => [row.id, row])),
    [ingredientRows],
  );
  const itemsByRecipe = useMemo(() => {
    const map = new Map<string, RecipeItemRow[]>();
    for (const item of itemRows) {
      const list = map.get(item.recipe_id);
      if (list) list.push(item);
      else map.set(item.recipe_id, [item]);
    }
    return map;
  }, [itemRows]);

  const recipes = useMemo<RecipeView[]>(
    () =>
      rows.map((row) => {
        const lines = itemsByRecipe.get(row.id) ?? [];
        let cost = 0;
        const ingredients = lines.map((line) => {
          const ingredient = line.ingredient_id
            ? ingredientById.get(line.ingredient_id)
            : undefined;
          const quantity = Number(line.quantity) || 0;
          const unitCost = Number(ingredient?.cost_per_unit ?? 0) || 0;
          cost += quantity * unitCost;
          return {
            id: line.id,
            name: ingredient?.name ?? "Unknown ingredient",
            quantity,
            unit: ingredient?.unit ?? "",
          };
        });
        return {
          id: row.id,
          name: row.name,
          menuItem: (row.menu_item_id ? menuItemById.get(row.menu_item_id) : null) ?? NONE,
          description: row.description ?? "",
          servings: row.servings != null ? Number(row.servings) || null : null,
          cost,
          ingredients,
        };
      }),
    [rows, itemsByRecipe, menuItemById, ingredientById],
  );

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RecipeRow | null>(null);
  const [name, setName] = useState("");
  const [menuItemId, setMenuItemId] = useState("");
  const [description, setDescription] = useState("");
  const [servings, setServings] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<RecipeRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  function openAdd() {
    setEditing(null);
    setName("");
    setMenuItemId("");
    setDescription("");
    setServings("");
    setLines([{ key: lineKey(), ingredientId: "", quantity: "" }]);
    setOpen(true);
  }

  function openEdit(row: RecipeRow) {
    setEditing(row);
    setName(row.name);
    setMenuItemId(row.menu_item_id ?? "");
    setDescription(row.description ?? "");
    setServings(row.servings != null ? String(Number(row.servings) || "") : "");
    const existing = itemsByRecipe.get(row.id) ?? [];
    setLines(
      existing.length
        ? existing.map((item) => ({
            key: lineKey(),
            ingredientId: item.ingredient_id ?? "",
            quantity: String(Number(item.quantity) || 0),
          }))
        : [{ key: lineKey(), ingredientId: "", quantity: "" }],
    );
    setOpen(true);
  }

  function close() {
    setOpen(false);
    setEditing(null);
  }

  function addLine() {
    setLines((prev) => [
      ...prev,
      { key: lineKey(), ingredientId: "", quantity: "" },
    ]);
  }

  function updateLine(key: string, patch: Partial<Line>) {
    setLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );
  }

  function removeLine(key: string) {
    setLines((prev) => prev.filter((line) => line.key !== key));
  }

  async function save() {
    if (!restaurantId) {
      toast("No restaurant context — please sign in again.", "danger");
      return;
    }
    if (!name.trim()) {
      toast("Give the recipe a name.", "danger");
      return;
    }
    setSaving(true);

    const recipePayload = {
      name: name.trim(),
      menu_item_id: menuItemId || null,
      description: description.trim() || null,
      servings: servings.trim() ? Number(servings) || null : null,
      restaurant_id: restaurantId,
      business_id: activeBusinessId ?? null,
    };

    let recipeId = editing?.id ?? null;
    if (editing) {
      const { error } = await supabase
        .from("recipes")
        .update(recipePayload)
        .eq("id", editing.id);
      if (error) {
        setSaving(false);
        toast(error.message, "danger");
        return;
      }
    } else {
      const { data, error } = await supabase
        .from("recipes")
        .insert(recipePayload)
        .select("id")
        .single();
      if (error) {
        setSaving(false);
        toast(error.message, "danger");
        return;
      }
      recipeId = (data as { id: string }).id;
    }

    if (!recipeId) {
      setSaving(false);
      return;
    }

    // Replace the ingredient lines for this recipe.
    const { error: deleteError } = await supabase
      .from("recipe_items")
      .delete()
      .eq("recipe_id", recipeId);
    if (deleteError) {
      setSaving(false);
      toast(deleteError.message, "danger");
      return;
    }

    const validLines = lines.filter((line) => line.ingredientId);
    if (validLines.length) {
      const { error: itemError } = await supabase.from("recipe_items").insert(
        validLines.map((line) => ({
          restaurant_id: restaurantId,
          business_id: activeBusinessId ?? null,
          recipe_id: recipeId,
          ingredient_id: line.ingredientId,
          quantity: Number(line.quantity) || 0,
        })),
      );
      if (itemError) {
        setSaving(false);
        toast(itemError.message, "danger");
        return;
      }
    }

    setSaving(false);
    refreshRecipes();
    refreshItems();
    toast(editing ? "Recipe updated." : "Recipe added.", "success");
    close();
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase
      .from("recipes")
      .delete()
      .eq("id", deleteTarget.id);
    setDeleting(false);
    setDeleteTarget(null);
    if (error) {
      toast(error.message, "danger");
      return;
    }
    refreshRecipes();
    refreshItems();
    toast("Recipe deleted.", "success");
  }

  const columns: Column<RecipeView>[] = [
    {
      key: "name",
      header: "Recipe",
      render: (row) => (
        <div className="min-w-0">
          <span className="font-medium text-foreground">{row.name}</span>
          {row.description ? (
            <span className="block truncate text-xs text-muted">
              {row.description}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "menuItem",
      header: "Menu item",
      render: (row) =>
        row.menuItem === NONE ? (
          <Badge tone="neutral">Unlinked</Badge>
        ) : (
          row.menuItem
        ),
    },
    {
      key: "servings",
      header: "Yield",
      render: (row) =>
        row.servings ? (
          <span className="text-sm text-foreground">
            {row.servings} serving{row.servings === 1 ? "" : "s"}
          </span>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      key: "cost",
      header: "Cost",
      render: (row) => (
        <div>
          <span className="font-medium text-foreground">
            {formatCurrency(row.cost)}
          </span>
          {row.servings ? (
            <span className="block text-xs text-muted">
              {formatCurrency(row.cost / row.servings)} / serving
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "ingredients",
      header: "Ingredients",
      render: (row) =>
        row.ingredients.length === 0 ? (
          <span className="text-muted">No ingredients</span>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {row.ingredients.map((ingredient) => (
              <span
                key={ingredient.id}
                className="rounded-full bg-background px-2 py-0.5 text-xs text-muted"
              >
                {ingredient.name}
                {ingredient.quantity ? ` · ${ingredient.quantity}${ingredient.unit ? ` ${ingredient.unit}` : ""}` : ""}
              </span>
            ))}
          </div>
        ),
    },
    {
      key: "__actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <div className="flex justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const original = rows.find((item) => item.id === row.id);
              if (original) openEdit(original);
            }}
          >
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-danger hover:bg-red-50"
            onClick={() => {
              const original = rows.find((item) => item.id === row.id);
              if (original) setDeleteTarget(original);
            }}
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recipes"
        description="Map menu items to the ingredients they consume."
      />

      <Card>
        <div className="flex items-center justify-end border-b border-border p-4">
          <Button onClick={openAdd}>
            <Plus className="h-4 w-4" />
            New recipe
          </Button>
        </div>
        <DataTable
          columns={columns}
          rows={recipes}
          getRowKey={(row) => row.id}
          empty={
            <div className="flex flex-col items-center gap-2 py-12 text-center">
              <p className="text-sm font-medium text-foreground">No recipes yet</p>
              <p className="max-w-sm text-xs text-muted">
                Create a recipe to link a menu item to the ingredients and
                quantities it uses.
              </p>
            </div>
          }
        />
      </Card>

      <Modal
        open={open}
        onClose={close}
        title={editing ? "Edit recipe" : "New recipe"}
        description="Define the dish and the ingredients it consumes."
        className="sm:max-w-2xl"
        footer={
          <>
            <Button variant="outline" onClick={close} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={saving}>
              {saving ? "Saving…" : editing ? "Save changes" : "Add recipe"}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Recipe name">
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Jollof Rice & Chicken"
              />
            </Field>
            <Field label="Menu item">
              <Select
                value={menuItemId}
                onChange={(event) => setMenuItemId(event.target.value)}
              >
                <option value="">{NONE}</option>
                {menuItemRows.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Yield (servings)">
              <Input
                type="number"
                min="1"
                step="1"
                value={servings}
                onChange={(event) => setServings(event.target.value)}
                placeholder="e.g. 4"
              />
            </Field>
            <Field label="Description">
              <Input
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Short note about this dish"
              />
            </Field>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-foreground">
                Ingredients
              </span>
              <Button variant="outline" size="sm" type="button" onClick={addLine}>
                <Plus className="h-4 w-4" />
                Add ingredient
              </Button>
            </div>

            {lines.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-xs text-muted">
                No ingredients added yet.
              </p>
            ) : (
              <div className="space-y-2">
                {lines.map((line) => {
                  const unit = line.ingredientId
                    ? ingredientById.get(line.ingredientId)?.unit ?? ""
                    : "";
                  return (
                    <div key={line.key} className="flex items-end gap-2">
                      <div className="flex-1">
                        <Select
                          value={line.ingredientId}
                          onChange={(event) =>
                            updateLine(line.key, { ingredientId: event.target.value })
                          }
                        >
                          <option value="">Select ingredient…</option>
                          {ingredientRows.map((ingredient) => (
                            <option key={ingredient.id} value={ingredient.id}>
                              {ingredient.name}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="w-32">
                        <Input
                          type="number"
                          step="0.001"
                          min="0"
                          value={line.quantity}
                          placeholder="Qty"
                          onChange={(event) =>
                            updateLine(line.key, { quantity: event.target.value })
                          }
                        />
                      </div>
                      <span className="w-10 pb-2 text-xs text-muted">{unit}</span>
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        className="text-danger hover:bg-red-50"
                        onClick={() => removeLine(line.key)}
                        aria-label="Remove ingredient"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete recipe"
        description={
          deleteTarget ? `"${deleteTarget.name}" will be removed.` : undefined
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => void confirmDelete()}
              disabled={deleting}
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          This removes the recipe and its ingredient lines. It does not affect
          menu items or stock levels.
        </p>
      </Modal>
    </div>
  );
}
