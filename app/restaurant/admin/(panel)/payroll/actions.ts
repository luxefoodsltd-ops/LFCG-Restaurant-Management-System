"use server";

import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { round2, toAmount } from "@/lib/savings";
import {
  buildMonimeDestination,
  createMonimePayout,
  getMonimePayout,
  isMonimeConfigured,
  monimeEnvironment,
  normalizePayoutStatus,
} from "@/lib/monime";
import { isPayoutVoid } from "@/lib/payouts";

export type PayrollResult = { error: string | null; status?: string };

export type MonimeStatus = {
  configured: boolean;
  environment: "test" | "live";
};

type Admin = ReturnType<typeof createAdminClient>;

/** Confirms the caller is signed in and belongs to the restaurant. */
async function requireMember(restaurantId: string): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "You must be signed in to run payroll.";
  const admin = createAdminClient();
  const { data: membership } = await admin
    .from("restaurant_members")
    .select("id")
    .eq("restaurant_id", restaurantId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership) return "You do not have access to this restaurant.";
  return null;
}

/** Live savings balance for one account, computed server-side as a guard. */
async function accountBalance(admin: Admin, accountId: string): Promise<number> {
  const { data: account } = await admin
    .from("savings_accounts")
    .select("opening_balance")
    .eq("id", accountId)
    .maybeSingle();

  const sum = (rows: { amount?: number | string }[] | null) =>
    (rows ?? []).reduce((total, row) => total + toAmount(row.amount), 0);

  const [entries, deposits, withdrawals] = await Promise.all([
    admin.from("savings_entries").select("amount").eq("account_id", accountId),
    admin.from("savings_deposits").select("amount").eq("account_id", accountId),
    admin
      .from("savings_withdrawals")
      .select("amount, payout_status")
      .eq("account_id", accountId),
  ]);

  const withdrawn = (withdrawals.data ?? [])
    .filter((row) => !isPayoutVoid((row as { payout_status?: string }).payout_status))
    .reduce((total, row) => total + toAmount(row.amount), 0);

  return round2(
    toAmount(account?.opening_balance) +
      sum(entries.data) +
      sum(deposits.data) -
      withdrawn,
  );
}

/** Lets the panel show whether live payouts can be sent yet. */
export async function getMonimeStatus(): Promise<MonimeStatus> {
  return { configured: isMonimeConfigured(), environment: monimeEnvironment() };
}

export type PayEmployeeInput = {
  restaurantId: string;
  businessId: string | null;
  accountId: string;
  staffId: string;
  amount: number;
  period: string;
  entryDate: string;
  notes?: string;
  mode: "cash" | "monime";
  createdByName?: string | null;
};

type StaffPayoutRow = {
  id: string;
  full_name: string;
  restaurant_id: string;
  business_id: string | null;
  payout_method: string | null;
  payout_account_number: string | null;
  payout_provider: string | null;
  payout_currency: string | null;
};

/**
 * Records a payroll payment. In "cash" mode it is only recorded against the
 * ledger (historical behaviour). In "monime" mode the same ledger row is
 * created first, then a live disbursement is sent from the business financial
 * account; the row's payout status tracks the transfer.
 */
export async function payEmployee(input: PayEmployeeInput): Promise<PayrollResult> {
  try {
    if (!input.restaurantId) return { error: "Restaurant not loaded yet." };
    if (!input.accountId) return { error: "Select a savings account to pay from." };
    if (!input.staffId) return { error: "Select the employee to pay." };
    const amount = round2(Number(input.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
      return { error: "Enter an amount greater than zero." };
    }
    if (input.mode === "monime" && !isMonimeConfigured()) {
      return {
        error:
          "Live payouts are not configured. Add the Monime keys, or record this as cash.",
      };
    }

    const guard = await requireMember(input.restaurantId);
    if (guard) return { error: guard };

    const admin = createAdminClient();

    const { data: account } = await admin
      .from("savings_accounts")
      .select("id, restaurant_id, business_id")
      .eq("id", input.accountId)
      .eq("restaurant_id", input.restaurantId)
      .maybeSingle();
    if (!account) return { error: "That savings account could not be found." };

    const { data: staffData } = await admin
      .from("staff_directory")
      .select(
        "id, full_name, restaurant_id, business_id, payout_method, payout_account_number, payout_provider, payout_currency",
      )
      .eq("id", input.staffId)
      .eq("restaurant_id", input.restaurantId)
      .maybeSingle();
    const staff = staffData as StaffPayoutRow | null;
    if (!staff) return { error: "That employee could not be found." };

    if (input.mode === "monime") {
      if (!staff.payout_method || !staff.payout_account_number) {
        return {
          error: `Add a payout destination for ${staff.full_name} before sending a live payment.`,
        };
      }
      // Monime needs the provider id for every destination (momo/bank/wallet).
      if (!staff.payout_provider) {
        return {
          error: `Select the payout provider for ${staff.full_name} before sending a live payment.`,
        };
      }
    }

    const available = await accountBalance(admin, account.id);
    if (amount > available + 0.0001) {
      return { error: "Amount exceeds the available balance of this account." };
    }

    const idempotencyKey = randomUUID();
    const { data: inserted, error: insertError } = await admin
      .from("savings_withdrawals")
      .insert({
        restaurant_id: input.restaurantId,
        business_id: input.businessId ?? null,
        account_id: account.id,
        amount,
        withdraw_type: "payroll",
        reason: input.period.trim() || "Payroll",
        payee_name: staff.full_name,
        staff_id: staff.id,
        entry_date: input.entryDate,
        notes: input.notes?.trim() || null,
        created_by_name: input.createdByName ?? null,
        provider: input.mode === "monime" ? "monime" : "cash",
        payout_status: input.mode === "monime" ? "pending" : "none",
        idempotency_key: idempotencyKey,
      })
      .select("id")
      .single();
    if (insertError || !inserted) {
      return { error: insertError?.message ?? "Could not record the payment." };
    }

    if (input.mode !== "monime") {
      return { error: null, status: "none" };
    }

    const withdrawalId = (inserted as { id: string }).id;
    try {
      const payout = await createMonimePayout({
        amount,
        currency: staff.payout_currency || "SLE",
        destination: buildMonimeDestination({
          method: staff.payout_method ?? "bank",
          accountNumber: staff.payout_account_number ?? "",
          provider: staff.payout_provider,
        }),
        idempotencyKey,
        metadata: {
          withdrawalId,
          employee: staff.full_name,
          period: input.period.trim() || null,
        },
      });
      await admin
        .from("savings_withdrawals")
        .update({
          payout_status: payout.status,
          payout_reference: payout.reference,
          payout_error: null,
        })
        .eq("id", withdrawalId);
      return { error: null, status: payout.status };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await admin
        .from("savings_withdrawals")
        .update({ payout_status: "failed", payout_error: message })
        .eq("id", withdrawalId);
      return { error: `Payout could not be sent: ${message}`, status: "failed" };
    }
  } catch (err) {
    return {
      error: `Could not run payroll: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

type WithdrawalRow = {
  id: string;
  restaurant_id: string;
  payout_reference: string | null;
  provider: string | null;
  payout_status: string | null;
  amount: number | string;
  account_id: string;
  staff_id: string | null;
  reason: string;
};

/** Re-queries Monime for the latest status of a recorded payout. */
export async function refreshPayoutStatus(input: {
  restaurantId: string;
  withdrawalId: string;
}): Promise<PayrollResult> {
  try {
    const guard = await requireMember(input.restaurantId);
    if (guard) return { error: guard };
    if (!isMonimeConfigured()) {
      return { error: "Monime is not configured." };
    }
    const admin = createAdminClient();
    const { data } = await admin
      .from("savings_withdrawals")
      .select("*")
      .eq("id", input.withdrawalId)
      .eq("restaurant_id", input.restaurantId)
      .maybeSingle();
    const row = data as WithdrawalRow | null;
    if (!row) return { error: "That payout could not be found." };
    if (!row.payout_reference) {
      return { error: "This payment has no Monime reference to check." };
    }
    const payout = await getMonimePayout(row.payout_reference);
    await admin
      .from("savings_withdrawals")
      .update({ payout_status: payout.status, payout_error: null })
      .eq("id", row.id);
    return { error: null, status: payout.status };
  } catch (err) {
    return {
      error: `Could not check payout status: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/** Re-attempts a failed / cancelled live payout using a fresh idempotency key. */
export async function retryPayout(input: {
  restaurantId: string;
  withdrawalId: string;
}): Promise<PayrollResult> {
  try {
    const guard = await requireMember(input.restaurantId);
    if (guard) return { error: guard };
    if (!isMonimeConfigured()) {
      return { error: "Monime is not configured." };
    }
    const admin = createAdminClient();
    const { data } = await admin
      .from("savings_withdrawals")
      .select("*")
      .eq("id", input.withdrawalId)
      .eq("restaurant_id", input.restaurantId)
      .maybeSingle();
    const row = data as WithdrawalRow | null;
    if (!row) return { error: "That payout could not be found." };
    if (row.provider !== "monime") {
      return { error: "Only live payouts can be retried." };
    }
    if (!isPayoutVoid(row.payout_status)) {
      return { error: "Only failed or cancelled payouts can be retried." };
    }
    if (!row.staff_id) {
      return { error: "This payout has no employee on file." };
    }

    const { data: staffData } = await admin
      .from("staff_directory")
      .select(
        "id, full_name, payout_method, payout_account_number, payout_provider, payout_currency",
      )
      .eq("id", row.staff_id)
      .maybeSingle();
    const staff = staffData as StaffPayoutRow | null;
    if (!staff?.payout_method || !staff.payout_account_number) {
      return { error: "This employee has no payout destination on file." };
    }

    const amount = round2(toAmount(row.amount));
    const available = await accountBalance(admin, row.account_id);
    if (amount > available + 0.0001) {
      return { error: "Amount now exceeds the available balance of this account." };
    }

    const idempotencyKey = randomUUID();
    await admin
      .from("savings_withdrawals")
      .update({ idempotency_key: idempotencyKey, payout_status: "pending" })
      .eq("id", row.id);

    const payout = await createMonimePayout({
      amount,
      currency: staff.payout_currency || "SLE",
      destination: buildMonimeDestination({
        method: staff.payout_method,
        accountNumber: staff.payout_account_number,
        provider: staff.payout_provider,
      }),
      idempotencyKey,
      metadata: { withdrawalId: row.id, employee: staff.full_name, retry: true },
    });
    await admin
      .from("savings_withdrawals")
      .update({
        payout_status: normalizePayoutStatus(payout.status),
        payout_reference: payout.reference,
        payout_error: null,
      })
      .eq("id", row.id);
    return { error: null, status: payout.status };
  } catch (err) {
    return {
      error: `Could not retry the payout: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
