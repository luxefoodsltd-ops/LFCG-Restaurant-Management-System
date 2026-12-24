"use client";

import { useEffect, useRef } from "react";
import { Printer } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";

type ReceiptSettings = {
  header: string;
  footer: string;
  showLogo: string;
  showVat: string;
  showServer: string;
  paperSize: string;
  vatRate: number;
  copies: string;
};

const DEFAULTS: ReceiptSettings = {
  header:
    "Luxe Foods Limited\n10 Sir Samuel Lewis Road, Aberdeen Road\nFreetown, Sierra Leone\nTel: +232 76 123 456",
  footer:
    "Thank you for dining with us!\nFollow @luxefoodsltd.com — your feedback is welcome.",
  showLogo: "enabled",
  showVat: "enabled",
  showServer: "enabled",
  paperSize: "80mm",
  vatRate: 15,
  copies: "1",
};

export default function ReceiptSettingsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, setValue, update, loading, saving, save } =
    useAppSetting<ReceiptSettings>("receipt", restaurantId, DEFAULTS);

  const baseline = useRef<ReceiptSettings | null>(null);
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
    toast("Receipt settings saved.");
  }

  return (
    <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
      <PageHeader
        title="Receipt"
        description="Customise printed and digital receipts for your customers."
      />

      <Card>
        <CardHeader>
          <CardTitle>Receipt content</CardTitle>
          <Printer className="h-4 w-4 text-muted" />
        </CardHeader>
        <CardBody className="space-y-5">
          <Field label="Header text" hint="Appears at the top of every receipt.">
            <Textarea
              value={value.header}
              onChange={(event) => update({ header: event.target.value })}
              placeholder="Business name and address"
            />
          </Field>
          <Field label="Footer text" hint="Appears below the order total.">
            <Textarea
              value={value.footer}
              onChange={(event) => update({ footer: event.target.value })}
              placeholder="Thank-you message or terms"
            />
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Display & format</CardTitle>
        </CardHeader>
        <CardBody className="grid gap-5 sm:grid-cols-2">
          <Field label="Show logo on receipt">
            <Select
              value={value.showLogo}
              onChange={(event) => update({ showLogo: event.target.value })}
            >
              <option value="enabled">Enabled</option>
              <option value="disabled">Disabled</option>
            </Select>
          </Field>
          <Field label="Show VAT / GST breakdown">
            <Select
              value={value.showVat}
              onChange={(event) => update({ showVat: event.target.value })}
            >
              <option value="enabled">Enabled</option>
              <option value="disabled">Disabled</option>
            </Select>
          </Field>
          <Field label="Show server name">
            <Select
              value={value.showServer}
              onChange={(event) => update({ showServer: event.target.value })}
            >
              <option value="enabled">Enabled</option>
              <option value="disabled">Disabled</option>
            </Select>
          </Field>
          <Field label="Paper size">
            <Select
              value={value.paperSize}
              onChange={(event) => update({ paperSize: event.target.value })}
            >
              <option value="58mm">58mm thermal</option>
              <option value="80mm">80mm thermal</option>
              <option value="a5">A5 sheet</option>
              <option value="a4">A4 sheet</option>
            </Select>
          </Field>
          <Field label="VAT / GST rate (%)">
            <Input
              type="number"
              value={value.vatRate}
              onChange={(event) => update({ vatRate: Number(event.target.value) })}
              placeholder="0.0"
            />
          </Field>
          <Field label="Copies per order">
            <Select
              value={value.copies}
              onChange={(event) => update({ copies: event.target.value })}
            >
              <option value="1">1 copy</option>
              <option value="2">2 copies</option>
              <option value="3">3 copies</option>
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
          <SaveButton label="Save receipt" disabled={saving} />
        </div>
      </Card>
    </SettingsForm>
  );
}
