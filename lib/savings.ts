// Shared savings maths so every screen agrees on how an account balance is
// derived: opening balance + recorded deductions + manual deposits (credits)
// − withdrawals & payroll (debits). Keeping this in one place means the
// balances shown on the savings report, the deposits page, the withdrawals
// page and payroll can never drift apart.

import { isPayoutVoid } from "@/lib/payouts";

export type SavingsAccountLike = {
  id: string;
  opening_balance: number | string;
};

export type SavingsEntryLike = {
  account_id: string;
  amount: number | string;
};

export type SavingsWithdrawalLike = {
  account_id: string;
  amount: number | string;
  /** A failed / cancelled live payout never moved money, so it is ignored. */
  payout_status?: string | null;
};

export type SavingsDepositLike = {
  account_id: string;
  amount: number | string;
};

export type AccountBalance = {
  id: string;
  opening: number;
  /** Money moved into the account from recorded deductions. */
  saved: number;
  /** Money paid in manually (deposits). */
  deposited: number;
  /** Money taken out via withdrawals + payroll payments. */
  withdrawn: number;
  /** Opening + saved + deposited − withdrawn. */
  balance: number;
};

export function toAmount(value: number | string | null | undefined): number {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Balances for every account, rounded to 2dp. */
export function summarizeAccounts(
  accounts: SavingsAccountLike[],
  entries: SavingsEntryLike[],
  withdrawals: SavingsWithdrawalLike[],
  deposits: SavingsDepositLike[] = [],
): AccountBalance[] {
  const savedByAccount = new Map<string, number>();
  for (const entry of entries) {
    savedByAccount.set(
      entry.account_id,
      (savedByAccount.get(entry.account_id) ?? 0) + toAmount(entry.amount),
    );
  }
  const withdrawnByAccount = new Map<string, number>();
  for (const withdrawal of withdrawals) {
    // A payout that failed / was cancelled never left the account.
    if (isPayoutVoid(withdrawal.payout_status)) continue;
    withdrawnByAccount.set(
      withdrawal.account_id,
      (withdrawnByAccount.get(withdrawal.account_id) ?? 0) + toAmount(withdrawal.amount),
    );
  }
  const depositedByAccount = new Map<string, number>();
  for (const deposit of deposits) {
    depositedByAccount.set(
      deposit.account_id,
      (depositedByAccount.get(deposit.account_id) ?? 0) + toAmount(deposit.amount),
    );
  }
  return accounts.map((account) => {
    const opening = toAmount(account.opening_balance);
    const saved = savedByAccount.get(account.id) ?? 0;
    const deposited = depositedByAccount.get(account.id) ?? 0;
    const withdrawn = withdrawnByAccount.get(account.id) ?? 0;
    return {
      id: account.id,
      opening: round2(opening),
      saved: round2(saved),
      deposited: round2(deposited),
      withdrawn: round2(withdrawn),
      balance: round2(opening + saved + deposited - withdrawn),
    };
  });
}

export function sumBalances(balances: AccountBalance[]): number {
  return round2(balances.reduce((sum, account) => sum + account.balance, 0));
}
