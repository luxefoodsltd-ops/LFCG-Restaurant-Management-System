"use client";

import { useMemo } from "react";
import { CalendarClock, User } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { BUILT_IN_ROLES } from "@/lib/permissions";
import { formatDate } from "@/lib/format";

type ShiftStatus = "Scheduled" | "Completed" | "Missed" | "Leave";

type ShiftItem = {
  id: string;
  staffName: string;
  role: string;
  shiftDate: string;
  startTime: string;
  endTime: string;
  status: ShiftStatus;
};

type ShiftRow = {
  id: string;
  staff_name: string;
  role: string | null;
  shift_date: string;
  start_time: string | null;
  end_time: string | null;
  status: string;
};

const statusOptions: ShiftStatus[] = ["Scheduled", "Completed", "Missed", "Leave"];
const roleOptions = BUILT_IN_ROLES;

const statusTone: Record<ShiftStatus, "success" | "warning" | "danger" | "neutral"> = {
  Scheduled: "neutral",
  Completed: "success",
  Missed: "danger",
  Leave: "warning",
};

function statusLabel(value: string): ShiftStatus {
  const match = statusOptions.find(
    (option) => option.toLowerCase() === value?.toLowerCase(),
  );
  return match ?? "Scheduled";
}

function toClock(value: string | null) {
  if (!value) return "";
  return value.slice(0, 5);
}

const columns: Column<ShiftItem>[] = [
  {
    key: "staffName",
    header: "Staff",
    render: (row) => (
      <div>
        <span className="flex items-center gap-2 font-medium text-foreground">
          <User className="h-4 w-4 text-muted" />
          {row.staffName}
        </span>
        {row.role ? <span className="ml-6 text-xs text-muted">{row.role}</span> : null}
      </div>
    ),
  },
  {
    key: "shiftDate",
    header: "Date",
    render: (row) => (
      <span className="flex items-center gap-2">
        <CalendarClock className="h-4 w-4 text-muted" />
        {formatDate(row.shiftDate)}
      </span>
    ),
  },
  {
    key: "startTime",
    header: "Shift",
    render: (row) => (
      <span className="tabular-nums text-muted">
        {row.startTime || "—"} – {row.endTime || "—"}
      </span>
    ),
  },
  {
    key: "status",
    header: "Status",
    className: "text-right",
    render: (row) => <Badge tone={statusTone[row.status]}>{row.status}</Badge>,
  },
];

const fields: CrudField<ShiftItem>[] = [
  { key: "staffName", label: "Staff name", span: 2, placeholder: "e.g. Aminata Kamara" },
  { key: "role", label: "Role", type: "select", options: roleOptions },
  { key: "status", label: "Status", type: "select", options: statusOptions },
  { key: "shiftDate", label: "Shift date", type: "date" },
  { key: "startTime", label: "Start time", type: "time" },
  { key: "endTime", label: "End time", type: "time" },
];

export default function StaffShiftsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const { toast } = useToast();

  const { rows, insert, update, remove } = useSupabaseTable<ShiftRow>("staff_shifts", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "shift_date", ascending: false },
  });

  const shifts = useMemo<ShiftItem[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        staffName: row.staff_name,
        role: row.role ?? "",
        shiftDate: row.shift_date,
        startTime: toClock(row.start_time),
        endTime: toClock(row.end_time),
        status: statusLabel(row.status),
      })),
    [rows],
  );

  function toFields(payload: Record<string, unknown>) {
    const start = String(payload.startTime ?? "").trim();
    const end = String(payload.endTime ?? "").trim();
    return {
      staff_name: String(payload.staffName ?? "").trim(),
      role: String(payload.role ?? "").trim() || null,
      shift_date: String(payload.shiftDate ?? "").trim() || new Date().toISOString().slice(0, 10),
      start_time: start || null,
      end_time: end || null,
      status: String(payload.status ?? "Scheduled").toLowerCase(),
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff Shifts"
        description="Schedule and track staff shifts for the active business unit."
      />
      <CrudTable
        initialRows={[]}
        rows={shifts}
        columns={columns}
        fields={fields}
        searchKeys={["staffName", "role"]}
        searchPlaceholder="Search staff..."
        filter={{ key: "status", label: "All statuses", options: statusOptions }}
        addLabel="Add shift"
        itemName="shift"
        idPrefix="SHIFT"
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
