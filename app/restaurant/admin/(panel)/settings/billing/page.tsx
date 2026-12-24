"use client";

import { useState } from "react";
import { BadgeCheck, Check, CreditCard, Receipt, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Field, Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";
import { formatCurrency, formatDate } from "@/lib/format";

type Plan = {
  name: string;
  price: number;
  features: string[];
  featured?: boolean;
};

const plans: Plan[] = [
  {
    name: "Basic",
    price: 29.99,
    features: ["1 outlet", "Up to 5 staff users", "Core POS & orders", "Email support"],
  },
  {
    name: "Professional",
    price: 79.99,
    featured: true,
    features: ["Up to 3 outlets", "Up to 20 staff users", "Advanced reports", "Priority support"],
  },
  {
    name: "Business",
    price: 149.99,
    features: ["Unlimited outlets", "Unlimited staff users", "API & integrations", "Dedicated manager"],
  },
];

type Invoice = {
  id: string;
  date: string;
  amount: number;
  status: "Paid" | "Pending" | "Failed";
};

const invoices: Invoice[] = [
  { id: "INV-2026-012", date: "2026-12-01", amount: 79.99, status: "Paid" },
  { id: "INV-2026-011", date: "2026-11-01", amount: 79.99, status: "Paid" },
  { id: "INV-2026-010", date: "2026-10-01", amount: 79.99, status: "Paid" },
  { id: "INV-2026-009", date: "2026-09-01", amount: 119.99, status: "Paid" },
  { id: "INV-2026-008", date: "2026-08-01", amount: 79.99, status: "Pending" },
];

const invoiceTone: Record<Invoice["status"], "success" | "warning" | "danger"> = {
  Paid: "success",
  Pending: "warning",
  Failed: "danger",
};

type PaymentMethod = {
  cardholder: string;
  brand: string;
  last4: string;
  expiry: string;
};

type BillingSettings = {
  plan: string;
  autoRenew: boolean;
  method: PaymentMethod;
};

const DEFAULTS: BillingSettings = {
  plan: "Professional",
  autoRenew: true,
  method: {
    cardholder: "Luxury Foods Ltd",
    brand: "Visa",
    last4: "4242",
    expiry: "08 / 2028",
  },
};

const CARD_BRANDS = ["Visa", "Mastercard", "Verve", "American Express"];

export default function BillingSettingsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { value, saving, save } = useAppSetting<BillingSettings>(
    "billing",
    restaurantId,
    DEFAULTS,
  );

  const currentPlan = plans.find((plan) => plan.name === value.plan) ?? plans[1];
  const method = value.method ?? DEFAULTS.method;

  const [methodOpen, setMethodOpen] = useState(false);
  const [draft, setDraft] = useState<PaymentMethod>(method);

  function openMethod() {
    setDraft(method);
    setMethodOpen(true);
  }

  async function saveMethod() {
    const result = await save({ ...value, method: draft });
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    setMethodOpen(false);
    toast("Payment method updated.", "success");
  }

  const columns: Column<Invoice>[] = [
    {
      key: "id",
      header: "Invoice",
      render: (row) => <span className="font-medium text-foreground">{row.id}</span>,
    },
    {
      key: "date",
      header: "Date",
      render: (row) => <span>{formatDate(row.date)}</span>,
    },
    {
      key: "amount",
      header: "Amount",
      className: "text-right",
      render: (row) => (
        <span className="tabular-nums font-medium text-foreground">
          {formatCurrency(row.amount, "USD")}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      className: "text-right",
      render: (row) => <Badge tone={invoiceTone[row.status]}>{row.status}</Badge>,
    },
  ];

  async function selectPlan(name: string) {
    const result = await save({ ...value, plan: name });
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    toast(`Switched to the ${name} plan.`);
  }

  async function cancelSubscription() {
    const result = await save({ ...value, autoRenew: false });
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    toast("Subscription cancellation requested.", "danger");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Billing"
        description="Manage your subscription plan, payment method and invoices."
      />

      <Card>
        <CardHeader>
          <CardTitle>Current plan</CardTitle>
          <Badge tone={value.autoRenew ? "success" : "warning"}>
            {value.autoRenew ? "Active" : "Cancelling"}
          </Badge>
        </CardHeader>
        <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-semibold text-foreground">
                {currentPlan.name}
              </span>
              <Badge tone="primary">Current</Badge>
            </div>
            <p className="mt-1 text-sm text-muted">
              {formatCurrency(currentPlan.price, "USD")} / month · renews{" "}
              {formatDate("2027-01-01")}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              disabled={saving}
              onClick={() =>
                toast("Choose a plan below to change your subscription.", "info")
              }
            >
              Change plan
            </Button>
            <Button variant="ghost" disabled={saving} onClick={cancelSubscription}>
              Cancel subscription
            </Button>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        {plans.map((plan) => {
          const isCurrent = plan.name === value.plan;
          return (
            <Card
              key={plan.name}
              className={plan.featured ? "border-primary ring-1 ring-primary/20" : undefined}
            >
              <CardBody className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    {plan.name}
                    {plan.featured ? <Sparkles className="h-4 w-4 text-primary" /> : null}
                  </span>
                  {isCurrent ? <Badge tone="primary">Current</Badge> : null}
                </div>
                <p>
                  <span className="text-2xl font-semibold text-foreground">
                    {formatCurrency(plan.price, "USD")}
                  </span>
                  <span className="text-xs text-muted"> / month</span>
                </p>
                <ul className="space-y-2 text-sm text-muted">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-center gap-2">
                      <Check className="h-4 w-4 text-primary" />
                      {feature}
                    </li>
                  ))}
                </ul>
                <Button
                  variant={isCurrent ? "outline" : "primary"}
                  className="w-full"
                  disabled={isCurrent || saving}
                  onClick={() => selectPlan(plan.name)}
                >
                  {isCurrent ? "Current plan" : `Upgrade to ${plan.name}`}
                </Button>
              </CardBody>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Payment method</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-border bg-background p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-light text-primary">
                <CreditCard className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-medium text-foreground">
                  {method.brand} ending {method.last4}
                </p>
                <p className="text-xs text-muted">Expires {method.expiry}</p>
              </div>
            </div>
            <Button variant="outline" className="w-full" onClick={openMethod}>
              <BadgeCheck className="h-4 w-4" />
              Update payment method
            </Button>
          </CardBody>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Invoices</CardTitle>
            <Receipt className="h-4 w-4 text-muted" />
          </CardHeader>
          <DataTable columns={columns} rows={invoices} getRowKey={(row) => row.id} />
        </Card>
      </div>

      <Modal
        open={methodOpen}
        onClose={() => setMethodOpen(false)}
        title="Update payment method"
        description="Card details are used for your subscription renewal."
        footer={
          <>
            <Button variant="outline" onClick={() => setMethodOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void saveMethod()} disabled={saving}>
              {saving ? "Saving…" : "Save card"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Cardholder name">
            <Input
              value={draft.cardholder}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, cardholder: event.target.value }))
              }
              placeholder="Name on card"
            />
          </Field>
          <Field label="Card brand">
            <Select
              value={draft.brand}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, brand: event.target.value }))
              }
            >
              {CARD_BRANDS.map((brand) => (
                <option key={brand} value={brand}>
                  {brand}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Last 4 digits">
              <Input
                value={draft.last4}
                inputMode="numeric"
                maxLength={4}
                onChange={(event) =>
                  setDraft((prev) => ({
                    ...prev,
                    last4: event.target.value.replace(/\D/g, "").slice(0, 4),
                  }))
                }
                placeholder="4242"
              />
            </Field>
            <Field label="Expiry">
              <Input
                value={draft.expiry}
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, expiry: event.target.value }))
                }
                placeholder="MM / YYYY"
              />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}
