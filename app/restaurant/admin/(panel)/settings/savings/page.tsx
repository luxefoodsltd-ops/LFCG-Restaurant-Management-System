"use client";

import { useMemo } from "react";
import { PiggyBank, Wallet } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { formatCurrency } from "@/lib/format";

type SavingsAccountView = {
  id: string;
  name: string;
  accountType: string;
  accountNumber: string;
  openingBalance: number;
  status: string;
  order: number;
};

type SavingsAccountRow = {
  id: string;
  name: string;
  account_type: string;
  account_number: string | null;
  opening_balance: number | string;
  is_active: boolean;
  sort_order: number;
};

type SavingsRuleView = {
  id: string;
  name: string;
  category: string;
  account: string;
  amount: number;
  status: string;
};

type SavingsRuleRow = {
  id: string;
  name: string;
  category_id: string | null;
  account_id: string;
  deduction_type: string;
  rate: number | string;
  is_active: boolean;
};

type CategoryRow = { id: string; name: string };

const ACCOUNT_TYPES = ["Cash", "Bank", "Mobile Money", "Other"];
const ALL_CATEGORIES = "All categories";

function typeLabel(value: string) {
  return (
    ACCOUNT_TYPES.find((type) => type.toLowerCase() === value.toLowerCase()) ??
    value.charAt(0).toUpperCase() + value.slice(1)
  );
}

const accountColumns: Column<SavingsAccountView>[] = [
  {
    key: "name",
    header: "Account",
    render: (row) => (
      <div>
        <p className="font-medium text-foreground">{row.name}</p>
        {row.accountNumber ? (
          <p className="text-xs text-muted">{row.accountNumber}</p>
        ) : null}
      </div>
    ),
  },
  {
    key: "accountType",
    header: "Type",
    render: (row) => <Badge tone="neutral">{row.accountType}</Badge>,
  },
  {
    key: "openingBalance",
    header: "Opening balance",
    className: "text-right",
    render: (row) => (
      <span className="tabular-nums">{formatCurrency(row.openingBalance)}</span>
    ),
  },
  {
    key: "status",
    header: "Status",
    render: (row) => (
      <Badge tone={row.status === "Active" ? "success" : "neutral"}>
        {row.status}
      </Badge>
    ),
  },
];

const accountFields: CrudField<SavingsAccountView>[] = [
  { key: "name", label: "Account name", span: 2, placeholder: "e.g. Cash Savings" },
  { key: "accountType", label: "Account type", type: "select", options: ACCOUNT_TYPES },
  {
    key: "accountNumber",
    label: "Account number / reference",
    optional: true,
    placeholder: "e.g. 12345678",
  },
  { key: "openingBalance", label: "Opening balance", type: "number", step: "0.01" },
  { key: "order", label: "Display order", type: "number" },
  { key: "status", label: "Status", type: "select", options: ["Active", "Inactive"] },
];

const ruleColumns: Column<SavingsRuleView>[] = [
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
  { key: "account", header: "Destination account", render: (row) => row.account },
  {
    key: "amount",
    header: "Daily amount",
    className: "text-right",
    render: (row) => (
      <span className="tabular-nums">{formatCurrency(row.amount)}</span>
    ),
  },
  {
    key: "status",
    header: "Status",
    render: (row) => (
      <Badge tone={row.status === "Active" ? "success" : "neutral"}>
        {row.status}
      </Badge>
    ),
  },
];

export default function SavingsSettingsPage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();

  const {
    rows: accountRows,
    insert: insertAccount,
    update: updateAccount,
    remove: removeAccount,
  } = useSupabaseTable<SavingsAccountRow>("savings_accounts", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "sort_order" },
  });

  const {
    rows: ruleRows,
    insert: insertRule,
    update: updateRule,
    remove: removeRule,
  } = useSupabaseTable<SavingsRuleRow>("savings_rules", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "created_at" },
  });

  const { rows: categoryRows } = useSupabaseTable<CategoryRow>("categories", {
    restaurantId,
    businessId: activeBusinessId,
    select: "id, name",
    orderBy: { column: "sort_order" },
  });

  const accounts = useMemo<SavingsAccountView[]>(
    () =>
      accountRows.map((row) => ({
        id: row.id,
        name: row.name,
        accountType: typeLabel(row.account_type),
        accountNumber: row.account_number ?? "",
        openingBalance: Number(row.opening_balance) || 0,
        status: row.is_active ? "Active" : "Inactive",
        order: row.sort_order,
      })),
    [accountRows],
  );

  const accountNameById = useMemo(
    () => new Map(accounts.map((account) => [account.id, account.name])),
    [accounts],
  );
  const accountIdByName = useMemo(
    () => new Map(accounts.map((account) => [account.name, account.id])),
    [accounts],
  );
  const categoryNameById = useMemo(
    () => new Map(categoryRows.map((category) => [category.id, category.name])),
    [categoryRows],
  );
  const categoryIdByName = useMemo(
    () => new Map(categoryRows.map((category) => [category.name, category.id])),
    [categoryRows],
  );

  const rules = useMemo<SavingsRuleView[]>(
    () =>
      ruleRows.map((row) => ({
        id: row.id,
        name: row.name,
        category: row.category_id
          ? categoryNameById.get(row.category_id) ?? ALL_CATEGORIES
          : ALL_CATEGORIES,
        account: accountNameById.get(row.account_id) ?? "—",
        amount: Number(row.rate) || 0,
        status: row.is_active ? "Active" : "Inactive",
      })),
    [ruleRows, categoryNameById, accountNameById],
  );

  const accountNames = useMemo(() => accounts.map((account) => account.name), [accounts]);
  const categoryNames = useMemo(
    () => categoryRows.map((category) => category.name),
    [categoryRows],
  );

  const ruleFields = useMemo<CrudField<SavingsRuleView>[]>(
    () => [
      { key: "name", label: "Rule name", span: 2, placeholder: "e.g. Daily drinks savings" },
      {
        key: "category",
        label: "Category",
        type: "select",
        options: [ALL_CATEGORIES, ...categoryNames],
        hint: "The category this deduction is taken from.",
      },
      {
        key: "account",
        label: "Destination account",
        type: "select",
        options: accountNames,
        hint: accountNames.length
          ? "Where the deducted amount is recorded."
          : "Add a savings account first.",
      },
      {
        key: "amount",
        label: "Daily amount",
        type: "number",
        step: "0.01",
        hint: "The fixed amount deducted from this category every day.",
      },
      { key: "status", label: "Status", type: "select", options: ["Active", "Inactive"] },
    ],
    [accountNames, categoryNames],
  );

  function accountToRow(payload: Record<string, unknown>) {
    return {
      name: String(payload.name ?? ""),
      account_type: String(payload.accountType ?? "Cash").toLowerCase(),
      account_number: payload.accountNumber ? String(payload.accountNumber) : null,
      opening_balance: Number(payload.openingBalance) || 0,
      sort_order: Number(payload.order) || 0,
      is_active: payload.status === "Active",
    };
  }

  function ruleToRow(payload: Record<string, unknown>) {
    const accountName = String(payload.account ?? "");
    const categoryName = String(payload.category ?? ALL_CATEGORIES);
    return {
      name: String(payload.name ?? ""),
      category_id:
        categoryName === ALL_CATEGORIES ? null : categoryIdByName.get(categoryName) ?? null,
      account_id: accountIdByName.get(accountName) ?? null,
      deduction_type: "fixed",
      rate: Number(payload.amount) || 0,
      is_active: payload.status === "Active",
    };
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Savings"
        description="Create the accounts that hold your deductions, then set the fixed amount taken from each menu category every day."
      />

      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-muted" />
          <h2 className="text-sm font-semibold text-foreground">Savings accounts</h2>
        </div>
        <CrudTable
          initialRows={[]}
          rows={accounts}
          columns={accountColumns}
          fields={accountFields}
          searchKeys={["name"]}
          searchPlaceholder="Search accounts..."
          addLabel="Add account"
          itemName="account"
          idPrefix="ACC"
          onCreate={async (payload) => {
            const { error } = await insertAccount({
              ...accountToRow(payload),
              restaurant_id: restaurantId,
              business_id: activeBusinessId ?? null,
            });
            if (error) toast(error, "danger");
          }}
          onUpdate={async (row, payload) => {
            const { error } = await updateAccount(row.id, accountToRow(payload));
            if (error) toast(error, "danger");
          }}
          onDelete={async (row) => {
            const { error } = await removeAccount(row.id);
            if (error) toast(error, "danger");
          }}
          empty={
            <div className="flex flex-col items-center gap-1 py-6 text-center">
              <Wallet className="h-5 w-5 text-muted" />
              <p className="text-sm font-medium text-foreground">No savings accounts</p>
              <p className="text-xs text-muted">
                Add an account to record daily deductions into.
              </p>
            </div>
          }
        />
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <PiggyBank className="h-4 w-4 text-muted" />
          <h2 className="text-sm font-semibold text-foreground">Deduction rules</h2>
        </div>
        <CrudTable
          initialRows={[]}
          rows={rules}
          columns={ruleColumns}
          fields={ruleFields}
          searchKeys={["name", "category", "account"]}
          searchPlaceholder="Search rules..."
          addLabel="Add rule"
          itemName="rule"
          idPrefix="RUL"
          onCreate={async (payload) => {
            const row = ruleToRow(payload);
            if (!row.account_id) {
              toast("Add a savings account before creating a rule.", "danger");
              return;
            }
            const { error } = await insertRule({
              ...row,
              restaurant_id: restaurantId,
              business_id: activeBusinessId ?? null,
            });
            if (error) toast(error, "danger");
          }}
          onUpdate={async (row, payload) => {
            const next = ruleToRow(payload);
            if (!next.account_id) {
              toast("Add a savings account before creating a rule.", "danger");
              return;
            }
            const { error } = await updateRule(row.id, next);
            if (error) toast(error, "danger");
          }}
          onDelete={async (row) => {
            const { error } = await removeRule(row.id);
            if (error) toast(error, "danger");
          }}
          empty={
            <div className="flex flex-col items-center gap-1 py-6 text-center">
              <PiggyBank className="h-5 w-5 text-muted" />
              <p className="text-sm font-medium text-foreground">No deduction rules</p>
              <p className="text-xs text-muted">
                Add a rule to deduct a fixed amount from a category every day.
              </p>
            </div>
          }
        />
      </div>
    </div>
  );
}
