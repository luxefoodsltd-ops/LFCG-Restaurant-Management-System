"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, Trash2, UtensilsCrossed } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";
import {
  PREPARATION_DEFAULTS,
  normalisePreparation,
  type PreparationSettings,
} from "@/lib/preparation";

const DEFAULTS: PreparationSettings = PREPARATION_DEFAULTS;

export default function PreparationSettingsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, setValue, update, loading, saving, save } =
    useAppSetting<PreparationSettings>("preparation", restaurantId, DEFAULTS);

  const baseline = useRef<PreparationSettings | null>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = value;
  }, [loading, value]);

  function addOption() {
    const next = draft.trim();
    if (!next) return;
    update({ options: normalisePreparation([...value.options, next]) });
    setDraft("");
  }

  function removeOption(option: string) {
    update({ options: value.options.filter((current) => current !== option) });
  }

  function renameOption(index: number, next: string) {
    update({
      options: value.options.map((option, i) => (i === index ? next : option)),
    });
  }

  async function handleSubmit() {
    const cleaned: PreparationSettings = {
      enabled: value.enabled,
      options: normalisePreparation(value.options),
    };
    const result = await save(cleaned);
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    baseline.current = cleaned;
    toast("Preparation settings saved.");
  }

  return (
    <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
      <PageHeader
        title="Preparation"
        description="Configure the method-of-preparation choices customers and staff can pick when placing an order."
      />

      <Card>
        <CardHeader>
          <CardTitle>Method of preparation</CardTitle>
          <UtensilsCrossed className="h-4 w-4 text-muted" />
        </CardHeader>
        <CardBody className="space-y-4">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-background p-4">
            <input
              type="checkbox"
              checked={value.enabled}
              onChange={(event) => update({ enabled: event.target.checked })}
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
            />
            <span className="space-y-1">
              <span className="block text-sm font-medium text-foreground">
                Ask customers to choose a preparation method
              </span>
              <span className="block text-xs text-muted">
                When enabled, the choice appears on the guest QR menu and the POS.
                Customers may select more than one option.
              </span>
            </span>
          </label>

          <div className="space-y-3">
            <p className="text-sm font-medium text-foreground">Options</p>
            {value.options.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-xs text-muted">
                No options yet. Add one below.
              </p>
            ) : (
              <div className="space-y-2">
                {value.options.map((option, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <Input
                      value={option}
                      onChange={(event) => renameOption(index, event.target.value)}
                      placeholder="e.g. No salt"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => removeOption(option)}
                      aria-label={`Remove ${option || "option"}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2">
              <Input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addOption();
                  }
                }}
                placeholder="Add an option, e.g. No onions"
              />
              <Button type="button" variant="outline" onClick={addOption}>
                <Plus className="h-4 w-4" />
                Add
              </Button>
            </div>
          </div>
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
