"use client";

import { useState } from "react";
import { Plus, Trash2, Users } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/providers/toast-provider";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";

type TableStatus = "Free" | "Occupied" | "Reserved";

type TableRow = {
  id: string;
  name: string;
  area: string | null;
  seats: number;
  status: TableStatus;
};

const statusTone: Record<TableStatus, "success" | "danger" | "warning"> = {
  Free: "success",
  Occupied: "danger",
  Reserved: "warning",
};

const statusCycle: TableStatus[] = ["Free", "Occupied", "Reserved"];

const statusToastTone: Record<TableStatus, "success" | "info" | "danger"> = {
  Free: "success",
  Occupied: "danger",
  Reserved: "info",
};

export default function TablesPage() {
  const { toast } = useToast();
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();

  const { rows: tables, loading, insert, update, remove } = useSupabaseTable<TableRow>(
    "restaurant_tables",
    { restaurantId, businessId: activeBusinessId, orderBy: { column: "name" } },
  );

  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [seats, setSeats] = useState("4");
  const [saving, setSaving] = useState(false);

  async function cycleStatus(table: TableRow) {
    const next =
      statusCycle[(statusCycle.indexOf(table.status) + 1) % statusCycle.length];
    const { error } = await update(table.id, { status: next });
    if (error) {
      toast(error, "danger");
      return;
    }
    toast(`${table.name} is now ${next.toLowerCase()}.`, statusToastTone[next]);
  }

  async function addTable() {
    if (!restaurantId || saving) return;
    if (!name.trim()) {
      toast("Please enter a table name.", "danger");
      return;
    }
    setSaving(true);
    const { error } = await insert({
      restaurant_id: restaurantId,
      business_id: activeBusinessId ?? null,
      name: name.trim(),
      area: area.trim() || null,
      seats: Number(seats) || 2,
      status: "Free",
    });
    setSaving(false);
    if (error) {
      toast(error, "danger");
      return;
    }
    toast(`${name.trim()} added.`);
    setName("");
    setArea("");
    setSeats("4");
    setOpen(false);
  }

  async function deleteTable(table: TableRow) {
    const { error } = await remove(table.id);
    if (error) {
      toast(error, "danger");
      return;
    }
    toast(`${table.name} removed.`);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tables"
        description="A live floor plan of every table, its seating capacity and current status."
        actions={
          <div className="flex items-center gap-2">
            <Badge tone="success">Free</Badge>
            <Badge tone="danger">Occupied</Badge>
            <Badge tone="warning">Reserved</Badge>
            <Button onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Add table
            </Button>
          </div>
        }
      />

      {tables.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted">
          {loading ? "Loading tables…" : "No tables yet. Add your first table."}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {tables.map((table) => (
            <div
              key={table.id}
              className="rounded-2xl border border-border bg-surface p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => cycleStatus(table)}
                  className="flex-1 text-left"
                  title="Tap to change status"
                >
                  <p className="text-lg font-semibold text-foreground">
                    {table.name}
                  </p>
                  <p className="text-xs text-muted">{table.area ?? "—"}</p>
                </button>
                <div className="flex flex-col items-end gap-2">
                  <Badge tone={statusTone[table.status]}>{table.status}</Badge>
                  <button
                    type="button"
                    onClick={() => deleteTable(table)}
                    aria-label={`Delete ${table.name}`}
                    className="rounded-lg p-1 text-muted hover:bg-background hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-2 text-sm text-muted">
                <Users className="h-4 w-4" />
                {table.seats} seats
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add table"
        description="Create a new table for this restaurant."
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={addTable} disabled={saving}>
              {saving ? "Saving…" : "Add table"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Table name">
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Table 13"
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Area">
              <Input
                value={area}
                onChange={(event) => setArea(event.target.value)}
                placeholder="e.g. Terrace"
              />
            </Field>
            <Field label="Seats">
              <Input
                type="number"
                min="1"
                value={seats}
                onChange={(event) => setSeats(event.target.value)}
              />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}
