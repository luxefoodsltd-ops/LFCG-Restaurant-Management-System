"use client";

import { useEffect, useRef } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle, CardBody } from "@/components/ui/card";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { Button } from "@/components/ui/button";
import { Input, Select, Label, Field } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";

type TargetKey = "bookings" | "food";

type TourismSettings = {
  enabled: string;
  rate: number;
  appliesTo: Record<TargetKey, boolean>;
};

const DEFAULTS: TourismSettings = {
  enabled: "disabled",
  rate: 3,
  appliesTo: { bookings: true, food: false },
};

const TARGETS: { key: TargetKey; name: string; hint: string }[] = [
  {
    key: "bookings",
    name: "Room bookings",
    hint: "Applied to hotel and guest room stays",
  },
  {
    key: "food",
    name: "Food orders",
    hint: "Applied to restaurant and room-service orders",
  },
];

export default function TourismLevyPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, setValue, update, loading, saving, save } =
    useAppSetting<TourismSettings>("charge-tourism", restaurantId, DEFAULTS);

  const baseline = useRef<TourismSettings | null>(null);
  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = value;
  }, [loading, value]);

  function toggleTarget(key: TargetKey, checked: boolean) {
    update({ appliesTo: { ...value.appliesTo, [key]: checked } });
  }

  async function handleSubmit() {
    const result = await save(value);
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    baseline.current = value;
    toast("Tourism levy settings saved.");
  }

  return (
    <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
      <PageHeader
        title="Tourism Levy"
        description="Manage the tourism levy required for hospitality businesses."
      />

      <Card>
        <CardHeader>
          <CardTitle>Tourism levy settings</CardTitle>
          <Badge tone={value.enabled === "enabled" ? "success" : "warning"}>
            {value.enabled === "enabled" ? "Active" : "Disabled"}
          </Badge>
        </CardHeader>
        <CardBody className="space-y-5">
          <p className="text-sm text-muted">
            The tourism levy applies to hospitality services. Configure the rate
            and choose whether it applies to room bookings, orders, or both.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Tourism levy">
              <Select
                value={value.enabled}
                onChange={(event) => update({ enabled: event.target.value })}
              >
                <option value="enabled">Enabled</option>
                <option value="disabled">Disabled</option>
              </Select>
            </Field>
            <Field label="Levy rate (%)" hint="Typical hospitality levy is 3–5%.">
              <Input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={value.rate}
                onChange={(event) => update({ rate: Number(event.target.value) })}
              />
            </Field>
          </div>
          <div>
            <Label>Applies to</Label>
            <div className="mt-2 space-y-2">
              {TARGETS.map((target) => (
                <label
                  key={target.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background px-4 py-3"
                >
                  <span>
                    <span className="block text-sm font-medium text-foreground">
                      {target.name}
                    </span>
                    <span className="block text-xs text-muted">
                      {target.hint}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={value.appliesTo[target.key]}
                    onChange={(event) => toggleTarget(target.key, event.target.checked)}
                    className="h-4 w-4 accent-[#16a34a]"
                  />
                </label>
              ))}
            </div>
          </div>
        </CardBody>
        <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-4">
          <p className="text-xs text-muted">
            Levy is collected from guests and reported separately.
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              type="button"
              onClick={() => {
                if (baseline.current) setValue(baseline.current);
              }}
            >
              Cancel
            </Button>
            <SaveButton disabled={saving} />
          </div>
        </div>
      </Card>
    </SettingsForm>
  );
}
