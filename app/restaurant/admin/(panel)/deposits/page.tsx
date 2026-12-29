"use client";

import { useMemo, useState } from "react";
import { ArrowUpCircle, Download, Landmark, Plus, Trash2, Wallet } from "lucide-react";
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
type WithdrawalRow = { id: string; account_id: string; amount: number | string };
type DepositRow = {
  id: string;
  account_id: string;
  amount: number | string;
  reason: string;
  source_name: string | null;
  entry_date: string;
  notes: string | null;
  created_at: string;
};

type DepositView = {
  id: string;
  date: string;
  account: string;
  reason: string;
  source: string;
  amount: number;
};

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

const emptyForm = {
  accountId: "",
  amount: "",
  reason: "",
  sourceName: "",
  entryDate: todayKey(),
  notes: "",
};

export default function DepositsPage() {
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
  const { rows: withdrawalRows } = useSupabaseTable<WithdrawalRow>("savings_withdrawals", {
    restaurantId,
    businessId: activeBusinessId,
    select: "id, account_id, amount",
  });
  const { rows: depositRows, insert, remove } = useSupabaseTable<DepositRow>(
    "savings_deposits",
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
  const availableTotal = balances.reduce((sum, account) => sum + account.balance, 0);

  const deposits = useMemo<DepositView[]>(
    () =>
      depositRows.map((row) => ({
        id: row.id,
        date: row.entry_date,
        account: accountNameById.get(row.account_id) ?? "—",
        reason: row.reason || "—",
        source: row.source_name ?? "—",
        amount: Number(row.amount) || 0,
      })),
    [depositRows, accountNameById],
  );

  const totalDeposited = deposits.reduce((sum, row) => sum + row.amount, 0);
  const monthPrefix = todayKey().slice(0, 7);
  const monthDeposited = deposits
    .filter((row) => row.date.startsWith(monthPrefix))
    .reduce((sum, row) => sum + row.amount, 0);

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
      toast("Select a savings account to deposit into.", "danger");
      return;
    }
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast("Enter an amount greater than zero.", "danger");
      return;
    }
    const reason = form.reason.trim();
    if (!reason) {
      toast("Please state the reason for the deposit.", "danger");
      return;
    }
    setSaving(true);
    const { error } = await insert({
      restaurant_id: restaurantId,
      business_id: activeBusinessId ?? null,
      account_id: account.id,
      amount: round2(amount),
      reason,
      source_name: form.sourceName.trim() || null,
      entry_date: form.entryDate || todayKey(),
      notes: form.notes.trim() || null,
      created_by_name: user?.fullName ?? null,
    });
    setSaving(false);
    if (error) {
      toast(error, "danger");
      return;
    }
    toast("Deposit recorded.");
    setOpen(false);
    resetForm();
  }

  function handleExport() {
    downloadCsv(
      "deposits.csv",
      deposits.map((row) => ({
        date: row.date,
        account: row.account,
        reason: row.reason,
        source: row.source,
        amount: row.amount,
      })),
      ["date", "account", "reason", "source", "amount"],
    );
  }

  const columns: Column<DepositView>[] = [
    {
      key: "date",
      header: "Date",
      render: (row) => <span className="tabular-nums">{formatDate(row.date)}</span>,
    },
    {
      key: "account",
      header: "Account",
      render: (row) => <span className="font-medium text-foreground">{row.account}</span>,
    },
    { key: "reason", header: "Reason", render: (row) => row.reason },
    { key: "source", header: "From", render: (row) => row.source },
    {
      key: "amount",
      header: "Amount",
      className: "text-right",
      render: (row) => (
        <span className="tabular-nums font-semibold text-success">
          +{formatCurrency(row.amount)}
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Deposits"
        description="Record money paid into any savings account, always stating the reason."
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
              disabled={accountRows.length === 0}
            >
              <Plus className="h-4 w-4" />
              Record deposit
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total deposited"
          value={formatCurrency(totalDeposited)}
          hint="All time"
          icon={ArrowUpCircle}
          tone="primary"
        />
        <StatCard
          label="This month"
          value={formatCurrency(monthDeposited)}
          hint="Current month"
          icon={Wallet}
          tone="warning"
        />
        <StatCard
          label="Deposits"
          value={String(deposits.length)}
          hint="Recorded entries"
          icon={Landmark}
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

      {accountRows.length === 0 ? (
        <Card>
          <CardBody>
            <p className="text-sm text-muted">
              No savings accounts yet. Add one in Settings → Savings before
              recording deposits.
            </p>
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Deposit history</CardTitle>
        </CardHeader>
        <DataTable
          columns={columns}
          rows={deposits}
          getRowKey={(row) => row.id}
          empty={
            <p className="py-6 text-center text-sm text-muted">
              No deposits recorded yet.
            </p>
          }
        />
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Record deposit"
        description="Money enters the selected savings account immediately."
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={saving}>
              {saving ? "Saving…" : "Record deposit"}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field
              label="Into account"
              hint={
                selectedBalance !== null
                  ? `Current balance: ${formatCurrency(selectedBalance)}`
                  : "Choose the savings account to deposit into."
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
          <Field label="Date">
            <Input
              type="date"
              value={form.entryDate}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, entryDate: event.target.value }))
              }
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Reason" hint="Why the money is being deposited.">
              <Input
                value={form.reason}
                placeholder="e.g. Daily cash banking, owner top-up, refund"
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, reason: event.target.value }))
                }
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="From" hint="Optional — where the money came from.">
              <Input
                value={form.sourceName}
                placeholder="e.g. Daily takings, owner, supplier refund"
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, sourceName: event.target.value }))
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
