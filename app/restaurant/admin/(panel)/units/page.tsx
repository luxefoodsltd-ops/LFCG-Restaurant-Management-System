"use client";

import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";

type Unit = {
  id: string;
  name: string;
  abbreviation: string;
};

type UnitRow = {
  id: string;
  name: string;
  abbreviation: string | null;
};

const columns: Column<Unit>[] = [
  {
    key: "name",
    header: "Unit name",
    render: (row) => (
      <span className="font-medium text-foreground">{row.name}</span>
    ),
  },
  {
    key: "abbr",
    header: "Abbreviation",
    render: (row) => (
      <Badge tone="primary" className="font-mono">
        {row.abbreviation || "—"}
      </Badge>
    ),
  },
];

const fields: CrudField<Unit>[] = [
  { key: "name", label: "Unit name", span: 2, placeholder: "e.g. Kilogram" },
  { key: "abbreviation", label: "Abbreviation", placeholder: "e.g. kg" },
];

export default function UnitsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<UnitRow>("units", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "name" },
  });

  const units: Unit[] = rows.map((row) => ({
    id: row.id,
    name: row.name,
    abbreviation: row.abbreviation ?? "",
  }));

  function toFields(payload: Record<string, unknown>) {
    return {
      name: String(payload.name ?? ""),
      abbreviation: String(payload.abbreviation ?? "") || null,
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Units"
        description="Measurement units used for ingredients and stock movements."
      />

      <CrudTable
        initialRows={[]}
        rows={units}
        columns={columns}
        fields={fields}
        searchKeys={["name", "abbreviation"]}
        searchPlaceholder="Search units..."
        addLabel="Add unit"
        itemName="unit"
        idPrefix="U"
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
    </div>
  );
}
