"use client";

import { useEffect, useRef } from "react";
import { Utensils } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { Field, Input, Select } from "@/components/ui/input";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";

type RoleLimit = {
  role: string;
  limit: number;
  discount: number;
};

type StaffMealsSettings = {
  mealsPerDay: string;
  dailyCostCap: number;
  chargeTo: string;
  approval: string;
  roleLimits: RoleLimit[];
};

const DEFAULTS: StaffMealsSettings = {
  mealsPerDay: "2",
  dailyCostCap: 300,
  chargeTo: "expense",
  approval: "enabled",
  roleLimits: [
    { role: "Kitchen", limit: 2, discount: 100 },
    { role: "Server", limit: 1, discount: 100 },
    { role: "Cashier", limit: 1, discount: 100 },
    { role: "Manager", limit: 1, discount: 100 },
  ],
};

export default function StaffMealsSettingsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, setValue, update, loading, saving, save } =
    useAppSetting<StaffMealsSettings>("staff-meals", restaurantId, DEFAULTS);

  const baseline = useRef<StaffMealsSettings | null>(null);
  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = value;
  }, [loading, value]);

  function patchRole(role: string, patch: Partial<RoleLimit>) {
    update({
      roleLimits: value.roleLimits.map((item) =>
        item.role === role ? { ...item, ...patch } : item,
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
    toast("Staff meal settings saved.");
  }

  return (
    <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
      <PageHeader
        title="Staff Meals"
        description="Define meal allowances, per-role limits and approval rules."
      />

      <Card>
        <CardHeader>
          <CardTitle>Allowance rules</CardTitle>
          <Utensils className="h-4 w-4 text-muted" />
        </CardHeader>
        <CardBody className="grid gap-5 sm:grid-cols-2">
          <Field label="Meals per day" hint="Maximum internal meals per staff member per day.">
            <Select
              value={value.mealsPerDay}
              onChange={(event) => update({ mealsPerDay: event.target.value })}
            >
              <option value="1">1 meal</option>
              <option value="2">2 meals</option>
              <option value="3">3 meals</option>
              <option value="unlimited">Unlimited</option>
            </Select>
          </Field>
          <Field label="Daily cost cap" hint="Maximum value of staff meals per employee, per day.">
            <Input
              type="number"
              value={value.dailyCostCap}
              onChange={(event) => update({ dailyCostCap: Number(event.target.value) })}
              placeholder="0.00"
            />
          </Field>
          <Field label="Charge to" hint="How staff meal costs are recorded.">
            <Select
              value={value.chargeTo}
              onChange={(event) => update({ chargeTo: event.target.value })}
            >
              <option value="expense">Staff expense</option>
              <option value="complimentary">Complimentary</option>
            </Select>
          </Field>
          <Field label="Approval required" hint="Require manager approval before serving.">
            <Select
              value={value.approval}
              onChange={(event) => update({ approval: event.target.value })}
            >
              <option value="enabled">Always required</option>
              <option value="above-cap">Only above cap</option>
              <option value="disabled">Not required</option>
            </Select>
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Per-role limits</CardTitle>
        </CardHeader>
        <CardBody className="space-y-5">
          {value.roleLimits.map((item) => (
            <div
              key={item.role}
              className="grid gap-4 rounded-xl border border-border bg-background p-4 sm:grid-cols-[180px_1fr_1fr] sm:items-end"
            >
              <span className="text-sm font-medium text-foreground sm:pb-2">{item.role}</span>
              <Field label="Meals allowed / day">
                <Input
                  type="number"
                  value={item.limit}
                  onChange={(event) =>
                    patchRole(item.role, { limit: Number(event.target.value) })
                  }
                />
              </Field>
              <Field label="Staff discount (%)">
                <Input
                  type="number"
                  value={item.discount}
                  onChange={(event) =>
                    patchRole(item.role, { discount: Number(event.target.value) })
                  }
                />
              </Field>
            </div>
          ))}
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
