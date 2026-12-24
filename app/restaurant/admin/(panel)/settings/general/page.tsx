"use client";

import { useEffect, useRef } from "react";
import { Globe, Languages, Store, Coins } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { Field, Input, Select } from "@/components/ui/input";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";

type GeneralSettings = {
  name: string;
  legalName: string;
  email: string;
  currency: string;
  language: string;
  timezone: string;
  dateFormat: string;
  weekStart: string;
};

const DEFAULTS: GeneralSettings = {
  name: "Luxe Foods Limited",
  legalName: "Luxe Foods Limited",
  email: "hello@luxefoodsltd.com",
  currency: "SLE",
  language: "en",
  timezone: "gmt",
  dateFormat: "dmy",
  weekStart: "mon",
};

export default function GeneralSettingsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, setValue, update, loading, saving, save } =
    useAppSetting<GeneralSettings>("general", restaurantId, DEFAULTS);

  const baseline = useRef<GeneralSettings | null>(null);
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
    toast("General settings saved.");
  }

  return (
    <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
      <PageHeader
        title="General"
        description="Core platform preferences for your Luxe Foods Limited account."
      />

      <Card>
        <CardHeader>
          <CardTitle>Restaurant identity</CardTitle>
          <Store className="h-4 w-4 text-muted" />
        </CardHeader>
        <CardBody className="space-y-5">
          <Field
            label="Restaurant name"
            hint="Shown on receipts, reports and the customer-facing menu."
          >
            <Input
              value={value.name}
              onChange={(event) => update({ name: event.target.value })}
              placeholder="e.g. Luxe Foods Limited"
            />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Legal / trading name">
              <Input
                value={value.legalName}
                onChange={(event) => update({ legalName: event.target.value })}
                placeholder="Registered business name"
              />
            </Field>
            <Field label="Contact email">
              <Input
                type="email"
                value={value.email}
                onChange={(event) => update({ email: event.target.value })}
                placeholder="name@example.com"
              />
            </Field>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Regional preferences</CardTitle>
        </CardHeader>
        <CardBody className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Currency" hint="Applied to all prices and reports.">
              <div className="relative">
                <Coins className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Select
                  value={value.currency}
                  onChange={(event) => update({ currency: event.target.value })}
                  className="pl-9"
                >
                  <option value="SLE">SLE — Sierra Leone Leone</option>
                  <option value="USD">USD — US Dollar</option>
                  <option value="EUR">EUR — Euro</option>
                  <option value="GBP">GBP — British Pound</option>
                </Select>
              </div>
            </Field>
            <Field label="Language">
              <div className="relative">
                <Languages className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Select
                  value={value.language}
                  onChange={(event) => update({ language: event.target.value })}
                  className="pl-9"
                >
                  <option value="en">English</option>
                  <option value="kri">Krio</option>
                  <option value="fr">French</option>
                </Select>
              </div>
            </Field>
            <Field label="Timezone">
              <div className="relative">
                <Globe className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <Select
                  value={value.timezone}
                  onChange={(event) => update({ timezone: event.target.value })}
                  className="pl-9"
                >
                  <option value="gmt">(GMT+00:00) Freetown</option>
                  <option value="gmt-london">(GMT+00:00) London</option>
                  <option value="utc">(UTC+00:00) Coordinated Universal Time</option>
                </Select>
              </div>
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Date format">
              <Select
                value={value.dateFormat}
                onChange={(event) => update({ dateFormat: event.target.value })}
              >
                <option value="dmy">DD MMM YYYY (20 Dec 2026)</option>
                <option value="mdy">MM/DD/YYYY (12/20/2026)</option>
                <option value="iso">YYYY-MM-DD (2026-12-20)</option>
              </Select>
            </Field>
            <Field label="Week starts on">
              <Select
                value={value.weekStart}
                onChange={(event) => update({ weekStart: event.target.value })}
              >
                <option value="mon">Monday</option>
                <option value="sun">Sunday</option>
              </Select>
            </Field>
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
          <SaveButton disabled={saving} />
        </div>
      </Card>
    </SettingsForm>
  );
}
