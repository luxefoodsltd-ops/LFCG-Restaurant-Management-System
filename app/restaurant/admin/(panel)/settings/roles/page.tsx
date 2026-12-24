"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Shield, ShieldCheck, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Field, Input } from "@/components/ui/input";
import { DataTable, type Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import {
  ALL_PERMISSION_IDS,
  PERMISSION_GROUPS,
  permissionLabel,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";

type RoleRow = {
  id: string;
  name: string;
  is_system: boolean;
  permissions: string[] | null;
};

type Role = {
  id: string;
  name: string;
  system: boolean;
  permissions: string[];
};

export default function RolesSettingsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<RoleRow>("roles", {
    restaurantId,
    orderBy: { column: "name" },
  });

  const roles = useMemo<Role[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        system: row.is_system,
        permissions: Array.isArray(row.permissions) ? row.permissions : [],
      })),
    [rows],
  );

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Role | null>(null);
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  function openAdd() {
    setEditing(null);
    setName("");
    setSelected([]);
    setOpen(true);
  }

  function openEdit(role: Role) {
    setEditing(role);
    setName(role.name);
    setSelected([...role.permissions]);
    setOpen(true);
  }

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleGroup(groupIds: string[], on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of groupIds) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return [...next];
    });
  }

  async function submit() {
    const trimmed = name.trim();
    if (!trimmed) {
      toast("Please enter a role name.", "danger");
      return;
    }
    if (!restaurantId) {
      toast("Restaurant not loaded yet.", "danger");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const { error } = await update(editing.id, {
          name: editing.system ? editing.name : trimmed,
          permissions: selected,
        });
        if (error) {
          toast(error, "danger");
          return;
        }
        toast("Role updated.", "success");
      } else {
        const { error } = await insert({
          restaurant_id: restaurantId,
          name: trimmed,
          permissions: selected,
          is_system: false,
        });
        if (error) {
          toast(error, "danger");
          return;
        }
        toast("Role added.", "success");
      }
      setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(role: Role) {
    if (role.system) {
      toast("Built-in roles cannot be deleted.", "danger");
      return;
    }
    const { error } = await remove(role.id);
    if (error) {
      toast(error, "danger");
      return;
    }
    toast("Role deleted.", "danger");
  }

  const columns: Column<Role>[] = [
    {
      key: "name",
      header: "Role",
      render: (row) => (
        <span className="flex items-center gap-2 font-medium text-foreground">
          <Shield className="h-4 w-4 text-muted" />
          {row.name}
        </span>
      ),
    },
    {
      key: "system",
      header: "Type",
      render: (row) =>
        row.system ? (
          <Badge tone="primary">
            <ShieldCheck className="h-3 w-3" />
            Built-in
          </Badge>
        ) : (
          <Badge tone="neutral">Custom</Badge>
        ),
    },
    {
      key: "permissions",
      header: "Responsibilities",
      render: (row) => {
        const labels = row.permissions.map(permissionLabel);
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={row.permissions.length ? "info" : "warning"}>
              {row.permissions.length} granted
            </Badge>
            {labels.slice(0, 2).map((label) => (
              <span key={label} className="text-xs text-muted">
                {label}
              </span>
            ))}
            {labels.length > 2 ? (
              <span className="text-xs text-muted">+{labels.length - 2} more</span>
            ) : null}
            {labels.length === 0 ? (
              <span className="text-xs text-muted">No access</span>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "__actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => openEdit(row)}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "text-danger hover:bg-red-50",
              row.system && "pointer-events-none opacity-40",
            )}
            onClick={() => handleDelete(row)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Roles"
        description="Define what each role can see and do across the platform."
        actions={
          <Button onClick={openAdd}>
            <Plus className="h-4 w-4" />
            Add role
          </Button>
        }
      />

      <Card>
        <DataTable
          columns={columns}
          rows={roles}
          getRowKey={(row) => row.id}
          empty={
            <p className="text-sm text-muted">
              No roles yet. Use “Add role” to define responsibilities.
            </p>
          }
        />
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? "Edit role" : "Add role"}
        description={
          editing
            ? "Update this role's responsibilities. Members with this role inherit them."
            : "Name the role and tick the responsibilities it should grant."
        }
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button onClick={submit} disabled={saving}>
              {saving
                ? "Saving..."
                : editing
                  ? "Save changes"
                  : "Add role"}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <Field
            label="Role name"
            hint={
              editing?.system
                ? "Built-in role names are fixed."
                : "Users are assigned to a role by this name."
            }
          >
            <Input
              value={name}
              disabled={Boolean(editing?.system)}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Shift supervisor"
            />
          </Field>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-semibold text-foreground">
                Responsibilities
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelected([...ALL_PERMISSION_IDS])}
                >
                  Select all
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelected([])}
                >
                  Clear
                </Button>
              </div>
            </div>
            <div className="max-h-80 space-y-4 overflow-y-auto rounded-xl border border-border p-4">
              {PERMISSION_GROUPS.map((group) => {
                const groupIds = group.permissions.map((p) => p.id);
                const allOn = groupIds.every((id) => selected.includes(id));
                return (
                  <div key={group.group}>
                    <div className="mb-2 flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                        {group.group}
                      </p>
                      <button
                        type="button"
                        onClick={() => toggleGroup(groupIds, !allOn)}
                        className="text-xs font-medium text-primary hover:underline"
                      >
                        {allOn ? "Clear" : "Select all"}
                      </button>
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {group.permissions.map((permission) => {
                        const checked = selected.includes(permission.id);
                        return (
                          <label
                            key={permission.id}
                            className={cn(
                              "flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-sm transition-colors",
                              checked
                                ? "border-primary bg-primary-light"
                                : "border-border hover:bg-background",
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggle(permission.id)}
                              className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
                            />
                            <span className="text-foreground">
                              {permission.label}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-muted">
              {selected.length}{" "}
              {selected.length === 1 ? "responsibility" : "responsibilities"} selected.
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
