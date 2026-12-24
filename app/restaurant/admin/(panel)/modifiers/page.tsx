"use client";

import { useMemo, useState } from "react";
import { Plus, SlidersHorizontal, Pencil, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Field, Input, Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { formatCurrency } from "@/lib/format";
import { useToast } from "@/components/providers/toast-provider";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";

type ModifierOption = {
  id: string;
  name: string;
  delta: number;
};

type ModifierGroup = {
  id: string;
  name: string;
  selection: "Single select" | "Multi select";
  required: boolean;
  options: ModifierOption[];
};

type GroupRow = {
  id: string;
  name: string;
  is_required: boolean;
  selection_type: string;
};

type ModifierRow = {
  id: string;
  group_id: string;
  name: string;
  price_delta: number;
};

const selectionOptions: ("Single select" | "Multi select")[] = [
  "Single select",
  "Multi select",
];

export default function ModifiersPage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();

  const groupsTable = useSupabaseTable<GroupRow>("modifier_groups", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "created_at" },
  });
  const optionsTable = useSupabaseTable<ModifierRow>("modifiers", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "created_at" },
  });

  const groups = useMemo<ModifierGroup[]>(() => {
    return groupsTable.rows.map((group) => ({
      id: group.id,
      name: group.name,
      selection: group.selection_type === "multi" ? "Multi select" : "Single select",
      required: group.is_required,
      options: optionsTable.rows
        .filter((option) => option.group_id === group.id)
        .map((option) => ({
          id: option.id,
          name: option.name,
          delta: Number(option.price_delta) || 0,
        })),
    }));
  }, [groupsTable.rows, optionsTable.rows]);

  // Group modal
  const [groupOpen, setGroupOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ModifierGroup | null>(null);
  const [groupName, setGroupName] = useState("");
  const [groupSelection, setGroupSelection] = useState<"Single select" | "Multi select">(
    "Single select",
  );
  const [groupRequired, setGroupRequired] = useState(false);

  // Option modal
  const [optionOpen, setOptionOpen] = useState(false);
  const [optionGroup, setOptionGroup] = useState<ModifierGroup | null>(null);
  const [editingOption, setEditingOption] = useState<ModifierOption | null>(null);
  const [optionName, setOptionName] = useState("");
  const [optionDelta, setOptionDelta] = useState("");

  function openAddGroup() {
    setEditingGroup(null);
    setGroupName("");
    setGroupSelection("Single select");
    setGroupRequired(false);
    setGroupOpen(true);
  }

  function openEditGroup(group: ModifierGroup) {
    setEditingGroup(group);
    setGroupName(group.name);
    setGroupSelection(group.selection);
    setGroupRequired(group.required);
    setGroupOpen(true);
  }

  async function saveGroup() {
    if (!groupName.trim()) {
      toast('Please fill in "Group name".', "danger");
      return;
    }
    const payload = {
      name: groupName.trim(),
      selection_type: groupSelection === "Multi select" ? "multi" : "single",
      is_required: groupRequired,
    };
    const result = editingGroup
      ? await groupsTable.update(editingGroup.id, payload)
      : await groupsTable.insert({
          ...payload,
          restaurant_id: restaurantId,
          business_id: activeBusinessId ?? null,
        });
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    toast(editingGroup ? "Changes saved." : "Modifier group added.");
    setGroupOpen(false);
  }

  async function deleteGroup(group: ModifierGroup) {
    const { error } = await groupsTable.remove(group.id);
    if (error) toast(error, "danger");
    else toast("Modifier group deleted.", "danger");
  }

  function openAddOption(group: ModifierGroup) {
    setOptionGroup(group);
    setEditingOption(null);
    setOptionName("");
    setOptionDelta("");
    setOptionOpen(true);
  }

  function openEditOption(group: ModifierGroup, option: ModifierOption) {
    setOptionGroup(group);
    setEditingOption(option);
    setOptionName(option.name);
    setOptionDelta(String(option.delta));
    setOptionOpen(true);
  }

  async function saveOption() {
    if (!optionName.trim()) {
      toast('Please fill in "Option name".', "danger");
      return;
    }
    if (!optionGroup) return;
    const payload = {
      name: optionName.trim(),
      price_delta: Number(optionDelta) || 0,
    };
    const result = editingOption
      ? await optionsTable.update(editingOption.id, payload)
      : await optionsTable.insert({
          ...payload,
          group_id: optionGroup.id,
          restaurant_id: restaurantId,
          business_id: activeBusinessId ?? null,
        });
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    toast(editingOption ? "Changes saved." : "Option added.");
    setOptionOpen(false);
  }

  async function deleteOption(option: ModifierOption) {
    const { error } = await optionsTable.remove(option.id);
    if (error) toast(error, "danger");
    else toast("Option deleted.", "danger");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Modifiers"
        description="Group optional add-ons and choices guests can attach to a dish, with price deltas."
        actions={
          <Button onClick={openAddGroup}>
            <Plus className="h-4 w-4" />
            New modifier group
          </Button>
        }
      />

      {groups.length === 0 ? (
        <EmptyState
          title="No modifier groups yet"
          description="Create a group (e.g. spice level or sides) and add the choices guests can pick."
          icon={<SlidersHorizontal className="h-6 w-6" />}
          action={
            <Button onClick={openAddGroup}>
              <Plus className="h-4 w-4" />
              New modifier group
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {groups.map((group) => (
            <Card key={group.id}>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <span className="rounded-xl bg-primary-light p-2 text-primary">
                    <SlidersHorizontal className="h-4 w-4" />
                  </span>
                  <div>
                    <CardTitle>{group.name}</CardTitle>
                    <p className="text-xs text-muted">
                      {group.options.length} option{group.options.length === 1 ? "" : "s"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {group.required ? (
                    <Badge tone="warning">Required</Badge>
                  ) : (
                    <Badge tone="neutral">Optional</Badge>
                  )}
                  <Badge tone="info">{group.selection}</Badge>
                </div>
              </CardHeader>
              <CardBody className="space-y-2">
                {group.options.length === 0 ? (
                  <p className="text-sm text-muted">No options yet.</p>
                ) : (
                  group.options.map((option) => (
                    <div
                      key={option.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2"
                    >
                      <span className="flex items-center gap-2 text-sm text-foreground">
                        {option.name}
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="text-sm font-medium text-muted">
                          {option.delta > 0 ? `+${formatCurrency(option.delta)}` : "Included"}
                        </span>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0"
                          aria-label={`Edit ${option.name}`}
                          onClick={() => openEditOption(group, option)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0 text-danger hover:bg-red-50"
                          aria-label={`Delete ${option.name}`}
                          onClick={() => deleteOption(option)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </span>
                    </div>
                  ))
                )}
                <div className="flex items-center justify-between pt-1">
                  <Button variant="outline" size="sm" onClick={() => openAddOption(group)}>
                    <Plus className="h-3.5 w-3.5" />
                    Add option
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => openEditGroup(group)}>
                      Edit group
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-danger hover:bg-red-50"
                      onClick={() => deleteGroup(group)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={groupOpen}
        onClose={() => setGroupOpen(false)}
        title={editingGroup ? "Edit modifier group" : "New modifier group"}
        description={
          editingGroup
            ? "Update the group details and save your changes."
            : "Create a group of choices guests can attach to a dish."
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setGroupOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveGroup}>
              {editingGroup ? "Save changes" : "Add group"}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Group name">
              <Input
                value={groupName}
                onChange={(event) => setGroupName(event.target.value)}
                placeholder="e.g. Spice level"
              />
            </Field>
          </div>
          <Field label="Selection">
            <Select
              value={groupSelection}
              onChange={(event) =>
                setGroupSelection(event.target.value as "Single select" | "Multi select")
              }
            >
              {selectionOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex items-end">
            <label className="flex h-10 items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={groupRequired}
                onChange={(event) => setGroupRequired(event.target.checked)}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              Required
            </label>
          </div>
        </div>
      </Modal>

      <Modal
        open={optionOpen}
        onClose={() => setOptionOpen(false)}
        title={editingOption ? "Edit option" : "Add option"}
        description={optionGroup ? `Group: ${optionGroup.name}` : undefined}
        footer={
          <>
            <Button variant="outline" onClick={() => setOptionOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveOption}>
              {editingOption ? "Save changes" : "Add option"}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Option name">
            <Input
              value={optionName}
              onChange={(event) => setOptionName(event.target.value)}
              placeholder="e.g. Extra hot"
            />
          </Field>
          <Field label="Price delta" hint="Leave 0 for included options.">
            <Input
              type="number"
              step="0.01"
              value={optionDelta}
              onChange={(event) => setOptionDelta(event.target.value)}
              placeholder="0"
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
