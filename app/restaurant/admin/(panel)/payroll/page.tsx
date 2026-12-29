"use client";

import { useMemo, useState } from "react";
import { Download, HandCoins, Plus, Trash2, UserRound, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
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

type AccountRow = { id: string; name: string; opening_balance: number | string };
type EntryRow = { id: string; account_id: string; amount: number | string };
type DepositRow = { id: string; account_id: string; amount: number | string };
type StaffRow = {
  id: string;
  full_name: string;
  role: string | null;
  status: string | null;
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
};

type PayrollView = {
  id: string;
  date: string;
  account: string;
  employee: string;
  period: string;
  amount: number;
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
  const { rows: withdrawalRows, insert, remove } = useSupabaseTable<WithdrawalRow>(
    "savings_withdrawals",
    {
      restaurantId,
      businessId: activeBusinessId,
      orderBy: { column: "entry_date", ascending: false },
    },
  );

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ ...emptyForm });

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
        })),
    [withdrawalRows, accountNameById, staffNameById],
  );

  const totalPaid = payroll.reduce((sum, row) => sum + row.amount, 0);
  const monthPrefix = todayKey().slice(0, 7);
  const monthPaid = payroll
    .filter((row) => row.date.startsWith(monthPrefix))
    .reduce((sum, row) => sum + row.amount, 0);
  const employeesPaid = new Set(payroll.map((row) => row.employee)).size;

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
    setSaving(true);
    const { error } = await insert({
      restaurant_id: restaurantId,
      business_id: activeBusinessId ?? null,
      account_id: account.id,
      amount: round2(amount),
      withdraw_type: "payroll",
      reason: form.period.trim() || monthLabel(),
      payee_name: staff.full_name,
      staff_id: staff.id,
      entry_date: form.entryDate || todayKey(),
      notes: form.notes.trim() || null,
      created_by_name: user?.fullName ?? null,
    });
    setSaving(false);
    if (error) {
      toast(error, "danger");
      return;
    }
    toast(`Payroll recorded for ${staff.full_name}.`);
    setOpen(false);
    resetForm();
  }

  function handleExport() {
    downloadCsv(
      "payroll.csv",
      payroll.map((row) => ({
        date: row.date,
        employee: row.employee,
        account: row.account,
        period: row.period,
        amount: row.amount,
      })),
      ["date", "employee", "account", "period", "amount"],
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
      render: (row) => (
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
      ),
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
        description="Pay employees straight from a savings account. Every payment is recorded as a saving-account withdrawal."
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
            <Button onClick={submit} disabled={saving}>
              {saving ? "Saving…" : "Pay employee"}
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
