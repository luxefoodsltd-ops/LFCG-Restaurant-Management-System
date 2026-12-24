"use client";

import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";

type ScheduleStatus = "Active" | "Scheduled" | "Ended";

type Schedule = {
  id: string;
  name: string;
  playlist: string;
  devices: string;
  startTime: string;
  endTime: string;
  days: string;
  status: ScheduleStatus;
};

type SchedulesSettings = {
  schedules: Schedule[];
};

const playlistOptions = [
  "All-Day Menu",
  "Breakfast Board",
  "Happy Hour Promo",
  "Weekend Brunch",
  "Welcome & Info",
];

const statusOptions: ScheduleStatus[] = ["Active", "Scheduled", "Ended"];

const DEFAULTS: SchedulesSettings = {
  schedules: [
    {
      id: "SC-01",
      name: "Breakfast rotation",
      playlist: "Breakfast Board",
      devices: "Lobby Screen, Dining Screen 1",
      startTime: "06:00",
      endTime: "11:00",
      days: "Mon–Sun",
      status: "Active",
    },
    {
      id: "SC-02",
      name: "All-day menu",
      playlist: "All-Day Menu",
      devices: "Dining Screen 1, Dining Screen 2, Bar Screen",
      startTime: "11:00",
      endTime: "17:00",
      days: "Mon–Sun",
      status: "Active",
    },
    {
      id: "SC-03",
      name: "Happy hour promo",
      playlist: "Happy Hour Promo",
      devices: "Bar Screen",
      startTime: "17:00",
      endTime: "20:00",
      days: "Fri–Sat",
      status: "Scheduled",
    },
  ],
};

const statusTone: Record<ScheduleStatus, "success" | "info" | "neutral"> = {
  Active: "success",
  Scheduled: "info",
  Ended: "neutral",
};

const columns: Column<Schedule>[] = [
  {
    key: "name",
    header: "Schedule",
    render: (row) => (
      <span className="font-medium text-foreground">{row.name}</span>
    ),
  },
  {
    key: "playlist",
    header: "Playlist",
    render: (row) => <Badge tone="primary">{row.playlist}</Badge>,
  },
  {
    key: "devices",
    header: "Devices",
    render: (row) => (
      <div className="flex flex-wrap gap-1.5">
        {row.devices
          .split(",")
          .map((device) => device.trim())
          .filter(Boolean)
          .map((device) => (
            <Badge key={device} tone="neutral">
              {device}
            </Badge>
          ))}
      </div>
    ),
  },
  {
    key: "startTime",
    header: "Start",
    render: (row) => row.startTime,
  },
  {
    key: "endTime",
    header: "End",
    render: (row) => row.endTime,
  },
  {
    key: "days",
    header: "Days",
    render: (row) => row.days,
  },
  {
    key: "status",
    header: "Status",
    render: (row) => <Badge tone={statusTone[row.status]}>{row.status}</Badge>,
  },
];

const fields: CrudField<Schedule>[] = [
  { key: "name", label: "Schedule name", span: 2, placeholder: "e.g. Breakfast rotation" },
  { key: "playlist", label: "Playlist", type: "select", options: playlistOptions },
  { key: "startTime", label: "Start time", placeholder: "e.g. 06:00" },
  { key: "endTime", label: "End time", placeholder: "e.g. 11:00" },
  { key: "days", label: "Days", placeholder: "e.g. Mon–Sun" },
  {
    key: "devices",
    label: "Devices",
    span: 2,
    placeholder: "Lobby Screen, Dining Screen 1",
    hint: "Comma-separated device names",
  },
  { key: "status", label: "Status", type: "select", options: statusOptions },
];

function toSchedule(payload: Record<string, unknown>, id: string): Schedule {
  return {
    id,
    name: String(payload.name ?? ""),
    playlist: String(payload.playlist ?? playlistOptions[0]),
    devices: String(payload.devices ?? ""),
    startTime: String(payload.startTime ?? ""),
    endTime: String(payload.endTime ?? ""),
    days: String(payload.days ?? ""),
    status: (payload.status as ScheduleStatus) ?? "Active",
  };
}

export default function SchedulesPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, save } = useAppSetting<SchedulesSettings>(
    "signage-schedules",
    restaurantId,
    DEFAULTS,
  );

  const schedules = value.schedules ?? [];

  async function persist(next: Schedule[]) {
    const result = await save({ schedules: next });
    if (result.error) toast(result.error, "danger");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Schedules"
        description="Automate which playlists play on which screens and when."
      />

      <CrudTable
        initialRows={[]}
        rows={schedules}
        columns={columns}
        fields={fields}
        searchKeys={["name", "playlist"]}
        searchPlaceholder="Search schedules..."
        filter={{
          key: "status",
          label: "All statuses",
          options: statusOptions,
        }}
        addLabel="New schedule"
        itemName="schedule"
        idPrefix="SC"
        onCreate={async (payload) => {
          const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
          await persist([...schedules, toSchedule(payload, id)]);
        }}
        onUpdate={async (row, payload) => {
          await persist(
            schedules.map((schedule) =>
              schedule.id === row.id ? toSchedule(payload, row.id) : schedule,
            ),
          );
        }}
        onDelete={async (row) => {
          await persist(schedules.filter((schedule) => schedule.id !== row.id));
        }}
      />
    </div>
  );
}
