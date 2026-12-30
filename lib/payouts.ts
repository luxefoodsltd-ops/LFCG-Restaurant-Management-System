// Shared payout helpers — safe to import from both client and server code.
// Kept free of any Node/secret imports so the panel and the server actions can
// agree on the same labels, tones and rules for a live payout.

export type PayoutMethod = "bank" | "momo" | "wallet";
export type PayoutProvider = "cash" | "monime";
export type PayoutStatus =
  | "none"
  | "pending"
  | "processing"
  | "completed"
  | "failed"
  | "cancelled";

export const PAYOUT_METHODS: { value: PayoutMethod; label: string }[] = [
  { value: "momo", label: "Mobile Money" },
  { value: "bank", label: "Bank Account" },
  { value: "wallet", label: "Digital Wallet" },
];

export function payoutMethodLabel(value: string | null | undefined): string {
  if (!value) return "—";
  return PAYOUT_METHODS.find((method) => method.value === value)?.label ?? value;
}

/**
 * Monime payout providers (the `providerId` every destination requires).
 * Sourced from GET /v1/momos?country=SL and GET /v1/banks?country=SL. Banks and
 * mobile-money are identified by their Monime-assigned ids.
 */
export const PAYOUT_PROVIDERS: Record<
  PayoutMethod,
  { value: string; label: string }[]
> = {
  momo: [
    { value: "m17", label: "Orange Money" },
    { value: "m18", label: "Afrimoney" },
  ],
  bank: [
    { value: "slb001", label: "Sierra Leone Commercial Bank" },
    { value: "slb002", label: "Rokel Commercial Bank" },
    { value: "slb004", label: "Guaranty Trust Bank (GTBank)" },
    { value: "slb007", label: "Access Bank" },
    { value: "slb008", label: "Zenith Bank" },
    { value: "slb009", label: "Sky Bank" },
    { value: "slb013", label: "Bloom Bank" },
  ],
  wallet: [{ value: "dw001", label: "Monime Wallet" }],
};

/** Human label for a stored provider id, per method. */
export function payoutProviderLabel(
  method: string | null | undefined,
  provider: string | null | undefined,
): string {
  if (!provider) return "—";
  const list = method ? PAYOUT_PROVIDERS[method as PayoutMethod] : undefined;
  return list?.find((entry) => entry.value === provider)?.label ?? provider;
}

export const PAYOUT_STATUS_LABELS: Record<PayoutStatus, string> = {
  none: "Recorded",
  pending: "Pending",
  processing: "Processing",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
};

export type PayoutTone = "neutral" | "success" | "warning" | "danger" | "info" | "primary";

export const PAYOUT_STATUS_TONES: Record<PayoutStatus, PayoutTone> = {
  none: "neutral",
  pending: "warning",
  processing: "info",
  completed: "success",
  failed: "danger",
  cancelled: "neutral",
};

export function payoutStatusLabel(value: string | null | undefined): string {
  const key = (value ?? "none") as PayoutStatus;
  return PAYOUT_STATUS_LABELS[key] ?? value ?? "—";
}

export function payoutStatusTone(value: string | null | undefined): PayoutTone {
  const key = (value ?? "none") as PayoutStatus;
  return PAYOUT_STATUS_TONES[key] ?? "neutral";
}

/**
 * A payout that will never move money. Its amount must not reduce the savings
 * balance until it is retried (a fresh row is created on retry).
 */
export function isPayoutVoid(status: string | null | undefined): boolean {
  return status === "failed" || status === "cancelled";
}

/** The payout fields an employee row carries. */
export type StaffPayoutFields = {
  payout_method: string | null;
  payout_account_number: string | null;
  payout_provider: string | null;
};

/** True when the employee has enough details to receive a live payout. */
export function hasPayoutDestination(
  staff: StaffPayoutFields | null | undefined,
): boolean {
  if (!staff) return false;
  // Monime requires a providerId for every destination (momo/bank/wallet), plus
  // the phone number (momo) or account/wallet number.
  if (!staff.payout_method || !staff.payout_account_number) return false;
  return Boolean(staff.payout_provider);
}
