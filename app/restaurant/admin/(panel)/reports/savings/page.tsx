"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Banknote,
  Download,
  Landmark,
  PiggyBank,
  Save,
  Trash2,
  Wallet,
} from "lucide-react";
import { summarizeAccounts } from "@/lib/savings";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { StatCard } from "@/components/ui/stat-card";
import { Badge } from "@/components/ui/badge";
import { DataTable, type Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useOrders, type LiveOrder } from "@/components/providers/orders-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { downloadCsv } from "@/lib/csv";
import { formatCurrency } from "@/lib/format";

type SavingsAccountRow = {
  id: string;
  name: string;
  opening_balance: number | string;
};

type SavingsRuleRow = {
  id: string;
  name: string;
  category_id: string | null;
  account_id: string;
  rate: number | string;
  is_active: boolean;
};

type SavingsEntryRow = {
  id: string;
  rule_id: string | null;
  account_id: string;
  category_id: string | null;
  entry_date: string;
  sales_amount: number | string;
  amount: number | string;
};

type SavingsWithdrawalRow = {
  id: string;
  account_id: string;
  amount: number | string;
};

type SavingsDepositRow = {
  id: string;
  account_id: string;
  amount: number | string;
};

type CategoryRow = { id: string; name: string };
type MenuItemRow = { id: string; category_id: string | null };

type PlannedDeduction = {
  ruleId: string;
  name: string;
  category: string;
  account: string;
  basis: number;
  amount: number;
  recorded: boolean;
};

type LedgerView = {
  id: string;
  date: string;
  rule: string;
  account: string;
  category: string;
  basis: number;
  amount: number;
};

function toDateKey(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

/** A day's sales are recognised from fully paid orders (regardless of status). */
function isPaidOrder(order: LiveOrder) {
  return order.paymentStatus === "paid";
}

/** The calendar day an order belongs to (the day the order was received). */
function orderDateKey(order: LiveOrder) {
  return toDateKey(order.createdAt);
}

/** Sales per menu category for a set of orders, from the sold menu item on each line. */
function categorySalesFor(
  orders: LiveOrder[],
  menuItemCategory: Map<string, string | null>,
) {
  const map = new Map<string, number>();
  for (const order of orders) {
    for (const item of order.items) {
      if (!item.menuItemId) continue;
      const categoryId = menuItemCategory.get(item.menuItemId);
      if (!categoryId) continue;
      map.set(categoryId, (map.get(categoryId) ?? 0) + item.lineTotal);
    }
  }
  return map;
}

export default function SavingsReportPage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const { orders } = useOrders();

  const [reportDate, setReportDate] = useState(() =>
    toDateKey(new Date().toISOString()),
  );

  const { rows: accountRows } = useSupabaseTable<SavingsAccountRow>(
    "savings_accounts",
    { restaurantId, businessId: activeBusinessId, orderBy: { column: "sort_order" } },
  );
  const { rows: ruleRows, loading: rulesLoading } = useSupabaseTable<SavingsRuleRow>(
    "savings_rules",
    { restaurantId, businessId: activeBusinessId, orderBy: { column: "created_at" } },
  );
  const {
    rows: entries,
    loading: entriesLoading,
    insert: insertEntry,
    update: updateEntry,
    remove: removeEntry,
  } = useSupabaseTable<SavingsEntryRow>("savings_entries", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "entry_date", ascending: false },
  });
  const { rows: categoryRows } = useSupabaseTable<CategoryRow>("categories", {
    restaurantId,
    businessId: activeBusinessId,
    select: "id, name",
  });
  const { rows: menuItemRows } = useSupabaseTable<MenuItemRow>("menu_items", {
    restaurantId,
    businessId: activeBusinessId,
    select: "id, category_id",
  });
  const { rows: withdrawalRows } = useSupabaseTable<SavingsWithdrawalRow>(
    "savings_withdrawals",
    {
      restaurantId,
      businessId: activeBusinessId,
      select: "id, account_id, amount",
    },
  );
  const { rows: depositRows } = useSupabaseTable<SavingsDepositRow>(
    "savings_deposits",
    {
      restaurantId,
      businessId: activeBusinessId,
      select: "id, account_id, amount",
    },
  );

  const accountById = useMemo(
    () => new Map(accountRows.map((account) => [account.id, account.name])),
    [accountRows],
  );
  const categoryNameById = useMemo(
    () => new Map(categoryRows.map((category) => [category.id, category.name])),
    [categoryRows],
  );
  const menuItemCategory = useMemo(
    () => new Map(menuItemRows.map((item) => [item.id, item.category_id])),
    [menuItemRows],
  );
  const ruleNameById = useMemo(
    () => new Map(ruleRows.map((rule) => [rule.id, rule.name])),
    [ruleRows],
  );

  // Sales are recognised from every paid order, bucketed by trading day.
  const paidOrders = useMemo(() => orders.filter(isPaidOrder), [orders]);
  const dayOrders = useMemo(
    () => paidOrders.filter((order) => orderDateKey(order) === reportDate),
    [paidOrders, reportDate],
  );
  const totalSales = useMemo(
    () => dayOrders.reduce((sum, order) => sum + order.total, 0),
    [dayOrders],
  );

  const activeRules = useMemo(
    () => ruleRows.filter((rule) => rule.is_active),
    [ruleRows],
  );

  const dayEntries = useMemo(
    () => entries.filter((entry) => entry.entry_date === reportDate),
    [entries, reportDate],
  );

  const planned = useMemo<PlannedDeduction[]>(() => {
    const categorySales = categorySalesFor(dayOrders, menuItemCategory);
    return activeRules.map((rule) => {
      const basis = rule.category_id
        ? categorySales.get(rule.category_id) ?? 0
        : totalSales;
      return {
        ruleId: rule.id,
        name: rule.name,
        category: rule.category_id
          ? categoryNameById.get(rule.category_id) ?? "—"
          : "All categories",
        account: accountById.get(rule.account_id) ?? "—",
        basis,
        amount: round2(Number(rule.rate) || 0),
        recorded: dayEntries.some((entry) => entry.rule_id === rule.id),
      };
    });
  }, [activeRules, dayOrders, menuItemCategory, totalSales, dayEntries, categoryNameById, accountById]);

  const totalDeducted = useMemo(
    () => round2(planned.reduce((sum, item) => sum + item.amount, 0)),
    [planned],
  );
  // The remaining balance is the day's total sales after every deduction.
  const remaining = round2(totalSales - totalDeducted);

  const accountBalances = useMemo(() => {
    const summary = summarizeAccounts(accountRows, entries, withdrawalRows, depositRows);
    const nameById = new Map(accountRows.map((account) => [account.id, account.name]));
    return summary.map((account) => ({
      ...account,
      name: nameById.get(account.id) ?? "—",
    }));
  }, [accountRows, entries, withdrawalRows, depositRows]);
  const totalBalance = useMemo(
    () => round2(accountBalances.reduce((sum, account) => sum + account.balance, 0)),
    [accountBalances],
  );
  const totalSaved = useMemo(
    () => round2(accountBalances.reduce((sum, account) => sum + account.saved, 0)),
    [accountBalances],
  );
  const totalDeposited = useMemo(
    () => round2(accountBalances.reduce((sum, account) => sum + account.deposited, 0)),
    [accountBalances],
  );
  const totalWithdrawn = useMemo(
    () => round2(accountBalances.reduce((sum, account) => sum + account.withdrawn, 0)),
    [accountBalances],
  );
  // Every paid order in this business, so "remaining apart from savings" reads as
  // the share of all-time sales that was never set aside into a savings account.
  const lifetimeSales = useMemo(
    () => round2(paidOrders.reduce((sum, order) => sum + order.total, 0)),
    [paidOrders],
  );
  const remainingApartFromSavings = round2(lifetimeSales - totalSaved);

  const ledger = useMemo<LedgerView[]>(
    () =>
      dayEntries.map((entry) => ({
        id: entry.id,
        date: entry.entry_date,
        rule: entry.rule_id ? ruleNameById.get(entry.rule_id) ?? "—" : "Manual",
        account: accountById.get(entry.account_id) ?? "—",
        category: entry.category_id
          ? categoryNameById.get(entry.category_id) ?? "—"
          : "All categories",
        basis: Number(entry.sales_amount) || 0,
        amount: Number(entry.amount) || 0,
      })),
    [dayEntries, ruleNameById, accountById, categoryNameById],
  );

  /** Writes one entry per active rule for a given day. Idempotent (rule + day). */
  async function recordEntriesForDate(dateKey: string, onlyMissing: boolean) {
    if (!restaurantId) return { failures: 0, recorded: 0 };
    const dayPaid = paidOrders.filter((order) => orderDateKey(order) === dateKey);
    const total = dayPaid.reduce((sum, order) => sum + order.total, 0);
    const catSales = categorySalesFor(dayPaid, menuItemCategory);
    let failures = 0;
    let recorded = 0;
    for (const rule of activeRules) {
      const existing = entries.find(
        (entry) => entry.rule_id === rule.id && entry.entry_date === dateKey,
      );
      if (onlyMissing && existing) continue;
      const basis = rule.category_id ? catSales.get(rule.category_id) ?? 0 : total;
      const amount = round2(Number(rule.rate) || 0);
      const payload = {
        rule_id: rule.id,
        account_id: rule.account_id,
        category_id: rule.category_id,
        entry_date: dateKey,
        deduction_type: "fixed",
        rate: amount,
        sales_amount: round2(basis),
        amount,
        restaurant_id: restaurantId,
        business_id: activeBusinessId ?? null,
      };
      const { error } = existing
        ? await updateEntry(existing.id, payload)
        : await insertEntry(payload);
      if (error) failures += 1;
      else recorded += 1;
    }
    return { failures, recorded };
  }

  async function recordDay() {
    if (!restaurantId) {
      toast("No restaurant context — please sign in again.", "danger");
      return;
    }
    if (activeRules.length === 0) {
      toast("No active deduction rules to record.", "danger");
      return;
    }
    const { failures } = await recordEntriesForDate(reportDate, false);
    if (failures > 0) {
      toast(`Savings recorded with ${failures} error(s).`, "danger");
      return;
    }
    toast(`Savings recorded for ${reportDate}.`);
  }

  // Auto-record closed days only (before today); the manual button records/overrides any day.
  const autoRef = useRef<string | null>(null);
  useEffect(() => {
    autoRef.current = null;
  }, [activeBusinessId]);

  useEffect(() => {
    if (!restaurantId || !activeBusinessId) return;
    if (autoRef.current === activeBusinessId) return;
    if (rulesLoading || entriesLoading) return;
    if (activeRules.length === 0) return;

    const todayKey = toDateKey(new Date().toISOString());
    const closedDates = Array.from(
      new Set(paidOrders.map(orderDateKey).filter((key) => key && key < todayKey)),
    )
      .sort()
      .slice(-31);
    const missing = closedDates.filter(
      (dateKey) => !entries.some((entry) => entry.entry_date === dateKey),
    );

    autoRef.current = activeBusinessId;
    if (missing.length === 0) return;

    void (async () => {
      for (const dateKey of missing) {
        await recordEntriesForDate(dateKey, true);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurantId, activeBusinessId, rulesLoading, entriesLoading, activeRules, paidOrders, entries]);

  function handleExport() {
    downloadCsv(
      `savings-${reportDate}.csv`,
      planned.map((item) => ({
        rule: item.name,
        category: item.category,
        account: item.account,
        sales_basis: item.basis,
        amount: item.amount,
        status: item.recorded ? "Recorded" : "Pending",
      })),
      ["rule", "category", "account", "sales_basis", "amount", "status"],
    );
  }

  const plannedColumns: Column<PlannedDeduction>[] = [
    {
      key: "name",
      header: "Rule",
      render: (row) => <span className="font-medium text-foreground">{row.name}</span>,
    },
    {
      key: "category",
      header: "Category",
      render: (row) => <Badge tone="neutral">{row.category}</Badge>,
    },
    { key: "account", header: "Account", render: (row) => row.account },
    {
      key: "basis",
      header: "Sales basis",
      className: "text-right",
      render: (row) => <span className="tabular-nums">{formatCurrency(row.basis)}</span>,
    },
    {
      key: "amount",
      header: "Deduct",
      className: "text-right",
      render: (row) => (
        <span className="font-medium tabular-nums text-foreground">
          {formatCurrency(row.amount)}
        </span>
      ),
    },
    {
      key: "recorded",
      header: "Status",
      render: (row) => (
        <Badge tone={row.recorded ? "success" : "warning"}>
          {row.recorded ? "Recorded" : "Pending"}
        </Badge>
      ),
    },
  ];

  const ledgerColumns: Column<LedgerView>[] = [
    { key: "rule", header: "Rule", render: (row) => <span className="font-medium text-foreground">{row.rule}</span> },
    {
      key: "category",
      header: "Category",
      render: (row) => <Badge tone="neutral">{row.category}</Badge>,
    },
    { key: "account", header: "Account", render: (row) => row.account },
    {
      key: "basis",
      header: "Sales basis",
      className: "text-right",
      render: (row) => <span className="tabular-nums">{formatCurrency(row.basis)}</span>,
    },
    {
      key: "amount",
      header: "Amount",
      className: "text-right",
      render: (row) => (
        <span className="font-medium tabular-nums text-foreground">
          {formatCurrency(row.amount)}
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
            void removeEntry(row.id).then(({ error }) => {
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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Savings"
        description="Deduct a fixed amount from each category every day, based on the day's paid sales, and record it into your accounts."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={handleExport}>
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button onClick={recordDay}>
              <Save className="h-4 w-4" />
              Record daily savings
            </Button>
          </div>
        }
      />

      <Card>
        <CardBody>
          <div className="grid gap-4 sm:max-w-xs">
            <Field
              label="Trading date"
              hint="Deductions are fixed daily amounts, taken after the day's paid sales."
            >
              <Input
                type="date"
                value={reportDate}
                onChange={(event) => setReportDate(event.target.value)}
              />
            </Field>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Paid sales"
          value={formatCurrency(totalSales)}
          hint={`${dayOrders.length} paid orders`}
          icon={Banknote}
        />
        <StatCard
          label="To deduct"
          value={formatCurrency(totalDeducted)}
          hint={`${planned.length} active rules`}
          icon={PiggyBank}
          tone="warning"
        />
        <StatCard
          label="Remaining"
          value={formatCurrency(remaining)}
          hint="Sales minus deductions"
          icon={Wallet}
          tone="info"
        />
        <StatCard
          label="Savings balance"
          value={formatCurrency(totalBalance)}
          hint="Across all accounts"
          icon={Landmark}
          tone="primary"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Deductions for {reportDate}</CardTitle>
          <Badge tone={planned.every((item) => item.recorded) && planned.length > 0 ? "success" : "warning"}>
            {planned.length === 0
              ? "No rules"
              : planned.every((item) => item.recorded)
                ? "All recorded"
                : "Pending"}
          </Badge>
        </CardHeader>
        <DataTable
          columns={plannedColumns}
          rows={planned}
          getRowKey={(row) => row.ruleId}
          empty={
            <p className="py-6 text-center text-sm text-muted">
              Add deduction rules in Settings → Savings to see them here.
            </p>
          }
        />
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Recorded ledger — {reportDate}</CardTitle>
          </CardHeader>
          <DataTable
            columns={ledgerColumns}
            rows={ledger}
            getRowKey={(row) => row.id}
            empty={
              <p className="py-6 text-center text-sm text-muted">
                No savings recorded for this date yet.
              </p>
            }
          />
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Account balances</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4 text-sm">
            {accountBalances.length === 0 ? (
              <p className="text-muted">No savings accounts yet.</p>
            ) : (
              accountBalances.map((account) => (
                <div
                  key={account.id}
                  className="space-y-1 border-b border-border pb-3 last:border-0"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="truncate font-medium text-foreground">{account.name}</p>
                    <span className="font-semibold text-foreground">
                      {formatCurrency(account.balance)}
                    </span>
                  </div>
                  <p className="text-xs text-muted">
                    Saved {formatCurrency(account.saved)}
                    {account.deposited > 0 ? (
                      <> · Deposited {formatCurrency(account.deposited)}</>
                    ) : null}
                    {account.withdrawn > 0 ? (
                      <> · Withdrawn {formatCurrency(account.withdrawn)}</>
                    ) : null}
                    {account.opening !== 0 ? (
                      <> · Opening {formatCurrency(account.opening)}</>
                    ) : null}
                  </p>
                </div>
              ))
            )}
            <div className="space-y-2 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Total saved</span>
                <span className="font-medium tabular-nums text-foreground">
                  {formatCurrency(totalSaved)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Total deposited</span>
                <span className="font-medium tabular-nums text-success">
                  +{formatCurrency(totalDeposited)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-muted">Total withdrawn &amp; payroll</span>
                <span className="font-medium tabular-nums text-danger">
                  -{formatCurrency(totalWithdrawn)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium text-foreground">Total in savings</span>
                <span className="font-semibold tabular-nums text-foreground">
                  {formatCurrency(totalBalance)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium text-foreground">
                  Remaining apart from savings
                </span>
                <span className="font-semibold tabular-nums text-foreground">
                  {formatCurrency(remainingApartFromSavings)}
                </span>
              </div>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
