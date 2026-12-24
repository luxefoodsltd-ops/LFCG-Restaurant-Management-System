"use client";

import { useEffect, useRef } from "react";
import { Clock } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { Input, Select } from "@/components/ui/input";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";

type DayHours = {
  day: string;
  open: string;
  close: string;
  status: string;
};

type HoursSettings = {
  days: DayHours[];
};

const DEFAULTS: HoursSettings = {
  days: [
    { day: "Monday", open: "08:00", close: "22:00", status: "open" },
    { day: "Tuesday", open: "08:00", close: "22:00", status: "open" },
    { day: "Wednesday", open: "08:00", close: "22:00", status: "open" },
    { day: "Thursday", open: "08:00", close: "23:00", status: "open" },
    { day: "Friday", open: "08:00", close: "23:30", status: "open" },
    { day: "Saturday", open: "09:00", close: "23:30", status: "open" },
    { day: "Sunday", open: "10:00", close: "21:00", status: "closed" },
  ],
};

export default function BusinessHoursSettingsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, setValue, update, loading, saving, save } =
    useAppSetting<HoursSettings>("hours", restaurantId, DEFAULTS);

  const baseline = useRef<HoursSettings | null>(null);
  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = value;
  }, [loading, value]);

  function patchDay(day: string, patch: Partial<DayHours>) {
    update({
      days: value.days.map((item) =>
        item.day === day ? { ...item, ...patch } : item,
      ),
    });
  }

  async function handleSubmit() {
    const result = await save(value);
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    baseline.current = value;
    toast("Business hours saved.");
  }

  return (
    <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
      <PageHeader
        title="Business Hours"
        description="Set your weekly opening schedule and mark closed days."
      />

      <Card>
        <CardHeader>
          <CardTitle>Opening hours</CardTitle>
          <Clock className="h-4 w-4 text-muted" />
        </CardHeader>
        <div className="divide-y divide-border">
          {value.days.map((item) => (
            <div
              key={item.day}
              className="grid gap-3 px-5 py-4 sm:grid-cols-[160px_1fr_1fr_150px] sm:items-center"
            >
              <span className="text-sm font-medium text-foreground">{item.day}</span>
              <div className="flex items-center gap-2">
                <span className="w-10 text-xs text-muted">Open</span>
                <Input
                  type="time"
                  value={item.open}
                  onChange={(event) => patchDay(item.day, { open: event.target.value })}
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="w-10 text-xs text-muted">Close</span>
                <Input
                  type="time"
                  value={item.close}
                  onChange={(event) => patchDay(item.day, { close: event.target.value })}
                />
              </div>
              <Select
                value={item.status}
                onChange={(event) => patchDay(item.day, { status: event.target.value })}
              >
                <option value="open">Open</option>
                <option value="closed">Closed</option>
                <option value="holiday">Holiday hours</option>
              </Select>
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-4">
          <p className="text-xs text-muted">
            Times use the restaurant timezone from General settings.
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              type="button"
              onClick={() =>
                setValue({ days: DEFAULTS.days.map((day) => ({ ...day })) })
              }
            >
              Reset
            </Button>
            <SaveButton label="Save hours" disabled={saving} />
          </div>
        </div>
      </Card>
    </SettingsForm>
  );
}
