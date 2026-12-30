"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  HandCoins,
  Info,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  UserRound,
  Wallet,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/modal";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { summarizeAccounts, round2 } from "@/lib/savings";
import { downloadCsv } from "@/lib/csv";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  hasPayoutDestination,
  isPayoutVoid,
  payoutMethodLabel,
  payoutProviderLabel,
  payoutStatusLabel,
  payoutStatusTone,
} from "@/lib/payouts";
import {
  getMonimeStatus,
  payEmployee,
  refreshPayoutStatus,
  retryPayout,
  type MonimeStatus,
} from "./actions";

type AccountRow = { id: string; name: string; opening_balance: number | string };
type EntryRow = { id: string; account_id: string; amount: number | string };
type DepositRow = { id: string; account_id: string; amount: number | string };
type StaffRow = {
  id: string;
  full_name: string;
  role: string | null;
  status: string | null;
  payout_method: string | null;
  payout_account_number: string | null;
  payout_provider: string | null;
};
type WithdrawalRow = {
  id: string;
  account_id: string;
  amount: number | string;
  withdraw_type: string;
  reason: string;
  payee_name: string | null;
  staff_id: string | null;
  entry_date: string;
  notes: string | null;
  created_at: string;
  provider: string | null;
  payout_status: string | null;
  payout_reference: string | null;
  payout_error: string | null;
};

type PayrollView = {
  id: string;
  date: string;
  account: string;
  employee: string;
  period: string;
  amount: number;
  provider: "cash" | "monime";
  status: string;
  reference: string | null;
  error: string | null;
};

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function monthLabel() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

const emptyForm = {
  accountId: "",
  staffId: "",
  amount: "",
  period: monthLabel(),
  entryDate: todayKey(),
  notes: "",
  mode: "cash" as "cash" | "monime",
};

export default function PayrollPage() {
  const { restaurant, user } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const { toast } = useToast();

  const { rows: accountRows } = useSupabaseTable<AccountRow>("savings_accounts", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "sort_order" },
  });
  const { rows: entryRows } = useSupabaseTable<EntryRow>("savings_entries", {
    restaurantId,
    businessId: activeBusinessId,
    select: "id, account_id, amount",
  });
  const { rows: depositRows } = useSupabaseTable<DepositRow>("savings_deposits", {
    restaurantId,
    businessId: activeBusinessId,
    select: "id, account_id, amount",
  });
  const { rows: staffRows } = useSupabaseTable<StaffRow>("staff_directory", {
    restaurantId,
    orderBy: { column: "full_name" },
  });
  const { rows: withdrawalRows, remove, refresh } = useSupabaseTable<WithdrawalRow>(
    "savings_withdrawals",
    {
      restaurantId,
      businessId: activeBusinessId,
      orderBy: { column: "entry_date", ascending: false },
    },
  );

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [monime, setMonime] = useState<MonimeStatus | null>(null);

  useEffect(() => {
    let active = true;
    void getMonimeStatus().then((status) => {
      if (active) setMonime(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const balances = useMemo(
    () => summarizeAccounts(accountRows, entryRows, withdrawalRows, depositRows),
    [accountRows, entryRows, withdrawalRows, depositRows],
  );
  const balanceById = useMemo(
    () => new Map(balances.map((account) => [account.id, account])),
    [balances],
  );
  const accountNameById = useMemo(
    () => new Map(accountRows.map((account) => [account.id, account.name])),
    [accountRows],
  );
  const staffNameById = useMemo(
    () => new Map(staffRows.map((staff) => [staff.id, staff.full_name])),
    [staffRows],
  );
  const availableTotal = balances.reduce((sum, account) => sum + account.balance, 0);

  // Payroll only — manual withdrawals live on their own page.
  const payroll = useMemo<PayrollView[]>(
    () =>
      withdrawalRows
        .filter((row) => row.withdraw_type === "payroll")
        .map((row) => ({
          id: row.id,
          date: row.entry_date,
          account: accountNameById.get(row.account_id) ?? "—",
          employee:
            (row.staff_id ? staffNameById.get(row.staff_id) : null) ??
            row.payee_name ??
            "—",
          period: row.reason || "—",
          amount: Number(row.amount) || 0,
          provider: row.provider === "monime" ? "monime" : "cash",
          status: row.payout_status ?? "none",
          reference: row.payout_reference,
          error: row.payout_error,
        })),
    [withdrawalRows, accountNameById, staffNameById],
  );

  const totalPaid = payroll.reduce((sum, row) => sum + row.amount, 0);
  const monthPrefix = todayKey().slice(0, 7);
  const monthPaid = payroll
    .filter((row) => row.date.startsWith(monthPrefix))
    .reduce((sum, row) => sum + row.amount, 0);
  const employeesPaid = new Set(payroll.map((row) => row.employee)).size;

  const selectedStaff = form.staffId
    ? staffRows.find((staff) => staff.id === form.staffId) ?? null
    : null;
  const selectedHasDestination = hasPayoutDestination(selectedStaff);
  const liveReady = monime?.configured === true;
  const canSubmit =
    form.mode === "cash" || (liveReady && selectedHasDestination);

  function resetForm() {
    setForm({ ...emptyForm });
  }

  async function submit() {
    if (!restaurantId) {
      toast("No restaurant context — please sign in again.", "danger");
      return;
    }
    const account = accountRows.find((row) => row.id === form.accountId);
    if (!account) {
      toast("Select a savings account to pay from.", "danger");
      return;
    }
    const staff = staffRows.find((row) => row.id === form.staffId);
    if (!staff) {
      toast("Select the employee to pay.", "danger");
      return;
    }
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast("Enter an amount greater than zero.", "danger");
      return;
    }
    const available = balanceById.get(account.id)?.balance ?? 0;
    if (amount > available + 0.0001) {
      toast(
        `Amount exceeds the available balance (${formatCurrency(available)}).`,
        "danger",
      );
      return;
    }
    if (form.mode === "monime") {
      if (!liveReady) {
        toast("Live payouts are not configured yet.", "danger");
        return;
      }
      if (!selectedHasDestination) {
        toast(`Add a payout destination for ${staff.full_name} first.`, "danger");
        return;
      }
    }

    setSaving(true);
    const result = await payEmployee({
      restaurantId,
      businessId: activeBusinessId ?? null,
      accountId: account.id,
      staffId: staff.id,
      amount: round2(amount),
      period: form.period,
      entryDate: form.entryDate || todayKey(),
      notes: form.notes,
      mode: form.mode,
      createdByName: user?.fullName ?? null,
    });
    setSaving(false);
    await refresh();

    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    toast(
      form.mode === "monime"
        ? `Live payout sent to ${staff.full_name}.`
        : `Payroll recorded for ${staff.full_name}.`,
    );
    setOpen(false);
    resetForm();
  }

  async function handleRefresh(row: PayrollView) {
    if (!restaurantId) return;
    setBusyId(row.id);
    const result = await refreshPayoutStatus({ restaurantId, withdrawalId: row.id });
    setBusyId(null);
    await refresh();
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    toast(`Status updated: ${payoutStatusLabel(result.status)}.`);
  }

  async function handleRetry(row: PayrollView) {
    if (!restaurantId) return;
    setBusyId(row.id);
    const result = await retryPayout({ restaurantId, withdrawalId: row.id });
    setBusyId(null);
    await refresh();
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    toast("Payout re-sent.", "success");
  }

  function handleExport() {
    downloadCsv(
      "payroll.csv",
      payroll.map((row) => ({
        date: row.date,
        employee: row.employee,
        account: row.account,
        period: row.period,
        method: row.provider === "monime" ? "Live payout" : "Cash",
        status: payoutStatusLabel(row.status),
        amount: row.amount,
      })),
      ["date", "employee", "account", "period", "method", "status", "amount"],
    );
  }

  const columns: Column<PayrollView>[] = [
    {
      key: "date",
      header: "Date",
      render: (row) => <span className="tabular-nums">{formatDate(row.date)}</span>,
    },
    {
      key: "employee",
      header: "Employee",
      render: (row) => (
        <span className="font-medium text-foreground">{row.employee}</span>
      ),
    },
    { key: "period", header: "Pay period", render: (row) => row.period },
    { key: "account", header: "Paid from", render: (row) => row.account },
    {
      key: "method",
      header: "Method",
      render: (row) =>
        row.provider === "monime" ? (
          <Badge tone="info">Live payout</Badge>
        ) : (
          <Badge tone="neutral">Cash</Badge>
        ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <div className="space-y-0.5">
          <Badge tone={payoutStatusTone(row.status)}>
            {payoutStatusLabel(row.status)}
          </Badge>
          {row.error ? (
            <p className="max-w-[180px] truncate text-[11px] text-danger" title={row.error}>
              {row.error}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "amount",
      header: "Amount",
      className: "text-right",
      render: (row) => (
        <span className="tabular-nums font-semibold text-danger">
          -{formatCurrency(row.amount)}
        </span>
      ),
    },
    {
      key: "actions",
      header: "",
      className: "text-right",
      render: (row) => {
        const canRefresh =
          row.provider === "monime" &&
          Boolean(row.reference) &&
          !isPayoutVoid(row.status) &&
          row.status !== "completed";
        const canRetry =
          row.provider === "monime" && isPayoutVoid(row.status) && liveReady;
        return (
          <div className="flex justify-end gap-2">
            {canRefresh ? (
              <Button
                variant="outline"
                size="sm"
                disabled={busyId === row.id}
                onClick={() => handleRefresh(row)}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </Button>
            ) : null}
            {canRetry ? (
              <Button
                variant="outline"
                size="sm"
                disabled={busyId === row.id}
                onClick={() => handleRetry(row)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry
              </Button>
            ) : null}
            {row.provider === "cash" || isPayoutVoid(row.status) ? (
              <Button
                variant="ghost"
                size="sm"
                className="text-danger hover:bg-red-50"
                onClick={() => {
                  void remove(row.id).then(({ error }) => {
                    if (error) toast(error, "danger");
                  });
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </Button>
            ) : null}
          </div>
        );
      },
    },
  ];

  const selectedBalance = form.accountId
    ? balanceById.get(form.accountId)?.balance ?? 0
    : null;
  const canPay = accountRows.length > 0 && staffRows.length > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payroll"
        description="Pay employees from a savings account — either record it as cash, or send a live payout to their bank / mobile-money account via Monime."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={handleExport}>
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button
              onClick={() => {
                resetForm();
                setOpen(true);
              }}
              disabled={!canPay}
            >
              <Plus className="h-4 w-4" />
              Pay employee
            </Button>
          </div>
        }
      />

      <MonimeBanner status={monime} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total paid"
          value={formatCurrency(totalPaid)}
          hint="All time"
          icon={HandCoins}
          tone="danger"
        />
        <StatCard
          label="This month"
          value={formatCurrency(monthPaid)}
          hint="Current month"
          icon={Wallet}
          tone="warning"
        />
        <StatCard
          label="Payments"
          value={String(payroll.length)}
          hint={`${employeesPaid} employee(s)`}
          icon={UserRound}
          tone="info"
        />
        <StatCard
          label="Available balance"
          value={formatCurrency(availableTotal)}
          hint="Across all accounts"
          icon={Wallet}
          tone="primary"
        />
      </div>

      {!canPay ? (
        <Card>
          <CardBody>
            <p className="text-sm text-muted">
              {accountRows.length === 0
                ? "No savings accounts yet. Add one in Settings → Savings before paying staff."
                : "No employees found. Add staff in Settings → Users before running payroll."}
            </p>
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Payroll history</CardTitle>
        </CardHeader>
        <DataTable
          columns={columns}
          rows={payroll}
          getRowKey={(row) => row.id}
          empty={
            <p className="py-6 text-center text-sm text-muted">
              No payroll payments recorded yet.
            </p>
          }
        />
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Pay employee"
        description="The amount leaves the selected savings account immediately."
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={saving || !canSubmit}>
              {saving
                ? "Saving…"
                : form.mode === "monime"
                  ? "Send live payout"
                  : "Pay employee"}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field
              label="From account"
              hint={
                selectedBalance !== null
                  ? `Available: ${formatCurrency(selectedBalance)}`
                  : "Choose the savings account to pay from."
              }
            >
              <Select
                value={form.accountId}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, accountId: event.target.value }))
                }
              >
                <option value="">Select an account</option>
                {accountRows.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.name} · {formatCurrency(balanceById.get(account.id)?.balance ?? 0)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Employee" hint="Who is being paid.">
              <Select
                value={form.staffId}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, staffId: event.target.value }))
                }
              >
                <option value="">Select an employee</option>
                {staffRows.map((staff) => (
                  <option key={staff.id} value={staff.id}>
                    {staff.full_name}
                    {staff.role ? ` · ${staff.role}` : ""}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Payment method">
              <Select
                value={form.mode}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    mode: event.target.value as "cash" | "monime",
                  }))
                }
              >
                <option value="cash">Cash — record only</option>
                <option value="monime" disabled={!liveReady}>
                  Live payout to employee account (Monime)
                </option>
              </Select>
            </Field>
          </div>
          {form.mode === "monime" ? (
            <div className="sm:col-span-2">
              <div className="rounded-xl border border-border bg-background p-3 text-sm">
                {selectedStaff ? (
                  selectedHasDestination ? (
                    <p className="text-muted">
                      Sending to{" "}
                      <span className="font-medium text-foreground">
                        {selectedStaff.full_name}
                      </span>{" "}
                      · {payoutMethodLabel(selectedStaff.payout_method)} ·{" "}
                      <span className="tabular-nums">
                        {selectedStaff.payout_account_number}
                      </span>
                      {selectedStaff.payout_provider
                        ? ` · ${payoutProviderLabel(
                            selectedStaff.payout_method,
                            selectedStaff.payout_provider,
                          )}`
                        : ""}
                    </p>
                  ) : (
                    <p className="text-danger">
                      {selectedStaff.full_name} has no payout destination yet. Add
                      their bank / mobile-money details in Settings → Users.
                    </p>
                  )
                ) : (
                  <p className="text-muted">Select an employee to see their destination.</p>
                )}
              </div>
            </div>
          ) : null}
          <Field label="Amount">
            <Input
              type="number"
              step="0.01"
              min="0"
              value={form.amount}
              placeholder="0.00"
              onChange={(event) =>
                setForm((prev) => ({ ...prev, amount: event.target.value }))
              }
            />
          </Field>
          <Field label="Pay period" hint="e.g. 2026-02 or Feb 2026.">
            <Input
              value={form.period}
              placeholder="Pay period"
              onChange={(event) =>
                setForm((prev) => ({ ...prev, period: event.target.value }))
              }
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Date">
              <Input
                type="date"
                value={form.entryDate}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, entryDate: event.target.value }))
                }
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Notes" hint="Optional.">
              <Textarea
                value={form.notes}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, notes: event.target.value }))
                }
              />
            </Field>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function MonimeBanner({ status }: { status: MonimeStatus | null }) {
  if (!status) return null;
  if (status.configured) {
    return (
      <Card>
        <CardBody>
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
            <div className="text-sm">
              <p className="font-medium text-foreground">
                Live payouts are enabled
              </p>
              <p className="text-muted">
                Connected to Monime in{" "}
                <span className="font-medium">{status.environment}</span> mode. Choose
                “Live payout” when paying an employee to send real money to their
                bank or mobile-money account.
              </p>
            </div>
          </div>
        </CardBody>
      </Card>
    );
  }
  return (
    <Card>
      <CardBody>
        <div className="flex items-start gap-3">
          <Info className="mt-0.5 h-5 w-5 text-blue-600" />
          <div className="space-y-1 text-sm">
            <p className="font-medium text-foreground">
              Live payouts are not configured yet
            </p>
            <p className="text-muted">
              Payroll works today as “Cash — record only”. To send real money to
              employees’ accounts, add your Monime keys to the environment
              (<span className="font-mono">MONIME_SECRET_KEY</span>,{" "}
              <span className="font-mono">MONIME_SPACE_ID</span>) and set{" "}
              <span className="font-mono">MONIME_ENV</span> to{" "}
              <span className="font-mono">live</span>.
            </p>
          </div>
        </div>
      </CardBody>
    </Card>
  );
}
