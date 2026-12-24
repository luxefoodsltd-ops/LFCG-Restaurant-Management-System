"use client";

import { Layers } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";
import { formatCurrency } from "@/lib/format";

type GroupItem = {
  id: string;
  name: string;
  description: string;
  items: number;
  price: number;
  status: "Active" | "Inactive";
};

type GroupItemsSettings = {
  groups: GroupItem[];
};

const DEFAULTS: GroupItemsSettings = { groups: [] };

const columns: Column<GroupItem>[] = [
  {
    key: "name",
    header: "Group",
    render: (row) => (
      <div>
        <p className="font-medium text-foreground">{row.name}</p>
        <p className="text-xs text-muted">{row.description}</p>
      </div>
    ),
  },
  {
    key: "items",
    header: "Items",
    render: (row) => <span>{row.items} items</span>,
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
      <Badge tone={row.status === "Active" ? "success" : "neutral"}>
        {row.status}
      </Badge>
    ),
  },
];

const fields: CrudField<GroupItem>[] = [
  {
    key: "name",
    label: "Group name",
    span: 2,
    placeholder: "e.g. Jollof Combo",
  },
  {
    key: "description",
    label: "Description",
    type: "textarea",
    span: 2,
    placeholder: "What's included in this group?",
  },
  { key: "items", label: "Items", type: "number" },
  { key: "price", label: "Price (SLE)", type: "number", step: "0.01" },
  {
    key: "status",
    label: "Status",
    type: "select",
    options: ["Active", "Inactive"],
  },
];

function toGroup(payload: Record<string, unknown>, id: string): GroupItem {
  return {
    id,
    name: String(payload.name ?? ""),
    description: String(payload.description ?? ""),
    items: Number(payload.items) || 0,
    price: Number(payload.price) || 0,
    status: payload.status === "Inactive" ? "Inactive" : "Active",
  };
}

export default function GroupItemsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, save } = useAppSetting<GroupItemsSettings>(
    "group-items",
    restaurantId,
    DEFAULTS,
  );

  const groups = value.groups ?? [];

  async function persist(next: GroupItem[]) {
    const result = await save({ groups: next });
    if (result.error) toast(result.error, "danger");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Group Items"
        description="Bundle dishes into combo meals and value deals with a single price."
      />

      <CrudTable
        initialRows={[]}
        rows={groups}
        columns={columns}
        fields={fields}
        searchKeys={["name", "id"]}
        searchPlaceholder="Search group items..."
        filter={{
          key: "status",
          label: "All statuses",
          options: ["Active", "Inactive"],
        }}
        addLabel="Add group"
        itemName="group item"
        idPrefix="GRP"
        onCreate={async (payload) => {
          const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
          await persist([...groups, toGroup(payload, id)]);
        }}
        onUpdate={async (row, payload) => {
          await persist(
            groups.map((group) =>
              group.id === row.id ? toGroup(payload, row.id) : group,
            ),
          );
        }}
        onDelete={async (row) => {
          await persist(groups.filter((group) => group.id !== row.id));
        }}
        empty={
          <div className="flex flex-col items-center gap-1 py-6 text-center">
            <Layers className="h-5 w-5 text-muted" />
            <p className="text-sm font-medium text-foreground">
              No group items yet
            </p>
            <p className="text-xs text-muted">
              Combine dishes to create your first combo meal.
            </p>
          </div>
        }
      />
    </div>
  );
}
