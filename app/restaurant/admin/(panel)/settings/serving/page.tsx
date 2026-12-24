"use client";

import { useEffect, useRef } from "react";
import { UtensilsCrossed } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";

type ServingSettings = {
  allowSideChoice: boolean;
};

const DEFAULTS: ServingSettings = {
  allowSideChoice: false,
};

export default function ServingSettingsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, setValue, update, loading, saving, save } =
    useAppSetting<ServingSettings>("serving", restaurantId, DEFAULTS);

  const baseline = useRef<ServingSettings | null>(null);
  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = value;
  }, [loading, value]);

  async function handleSubmit() {
    const result = await save(value);
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    baseline.current = value;
    toast("Serving settings saved.");
  }

  return (
    <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
      <PageHeader
        title="Serving"
        description="Control how customers pick sides when ordering dishes that include one."
      />

      <Card>
        <CardHeader>
          <CardTitle>Side selection</CardTitle>
          <UtensilsCrossed className="h-4 w-4 text-muted" />
        </CardHeader>
        <CardBody className="space-y-4">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-4">
            <input
              type="checkbox"
              checked={value.allowSideChoice}
              onChange={(event) => update({ allowSideChoice: event.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
            />
            <span className="space-y-1">
              <span className="block text-sm font-medium text-foreground">
                Allow customer to choose a side
              </span>
              <span className="block text-xs text-muted">
                Customers must choose one included side for each serving before
                placing their order.
              </span>
            </span>
          </label>
          <p className="text-xs text-muted">
            Dishes that require a side are flagged individually from{" "}
            <span className="font-medium text-foreground">Menu Management &rsaquo; Food Items</span>.
          </p>
        </CardBody>
        <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-4">
          <Button
            variant="ghost"
            type="button"
            onClick={() => {
              if (baseline.current) setValue(baseline.current);
            }}
          >
            Cancel
          </Button>
          <SaveButton label="Save settings" disabled={saving} />
        </div>
      </Card>
    </SettingsForm>
  );
}
