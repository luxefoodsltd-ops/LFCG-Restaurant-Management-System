"use client";

import { useEffect, useRef } from "react";
import { BarChart3 } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { Field, Select } from "@/components/ui/input";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";

type ReportSettings = {
  range: string;
  reportType: string;
  includeTaxes: string;
  rounding: string;
  decimals: string;
  currencyPosition: string;
};

const DEFAULTS: ReportSettings = {
  range: "last-7",
  reportType: "sales",
  includeTaxes: "enabled",
  rounding: "nearest",
  decimals: "2",
  currencyPosition: "prefix",
};

export default function ReportSettingsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, setValue, update, loading, saving, save } =
    useAppSetting<ReportSettings>("reports", restaurantId, DEFAULTS);

  const baseline = useRef<ReportSettings | null>(null);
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
    toast("Report settings saved.");
  }

  return (
    <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
      <PageHeader
        title="Reports Settings"
        description="Defaults applied when generating sales and performance reports."
      />

      <Card>
        <CardHeader>
          <CardTitle>Report defaults</CardTitle>
          <BarChart3 className="h-4 w-4 text-muted" />
        </CardHeader>
        <CardBody className="grid gap-5 sm:grid-cols-2">
          <Field label="Default report range">
            <Select
              value={value.range}
              onChange={(event) => update({ range: event.target.value })}
            >
              <option value="today">Today</option>
              <option value="last-7">Last 7 days</option>
              <option value="last-30">Last 30 days</option>
              <option value="this-month">This month</option>
              <option value="last-month">Last month</option>
            </Select>
          </Field>
          <Field label="Default report type">
            <Select
              value={value.reportType}
              onChange={(event) => update({ reportType: event.target.value })}
            >
              <option value="sales">Sales report</option>
              <option value="item-sales">Item sales report</option>
              <option value="daily">Daily report</option>
              <option value="stock">Stock report</option>
            </Select>
          </Field>
          <Field label="Include taxes" hint="Show tax-inclusive figures in report totals.">
            <Select
              value={value.includeTaxes}
              onChange={(event) => update({ includeTaxes: event.target.value })}
            >
              <option value="enabled">Enabled</option>
              <option value="disabled">Disabled</option>
            </Select>
          </Field>
          <Field label="Rounding">
            <Select
              value={value.rounding}
              onChange={(event) => update({ rounding: event.target.value })}
            >
              <option value="none">No rounding</option>
              <option value="nearest">Round to nearest</option>
              <option value="up">Round up</option>
              <option value="down">Round down</option>
            </Select>
          </Field>
          <Field label="Decimal places">
            <Select
              value={value.decimals}
              onChange={(event) => update({ decimals: event.target.value })}
            >
              <option value="0">0</option>
              <option value="1">1</option>
              <option value="2">2</option>
            </Select>
          </Field>
          <Field label="Currency symbol position" hint="How currency is shown in exports.">
            <Select
              value={value.currencyPosition}
              onChange={(event) => update({ currencyPosition: event.target.value })}
            >
              <option value="prefix">Before amount (SLE 1,200)</option>
              <option value="suffix">After amount (1,200 SLE)</option>
            </Select>
          </Field>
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
