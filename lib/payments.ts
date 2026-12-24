export type PaymentMethod = "cash" | "mobile_money" | "card";

export const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "mobile_money", label: "Mobile Money" },
  { value: "card", label: "Card" },
];

export const PAYMENT_LABELS: Record<string, string> = {
  cash: "Cash",
  mobile_money: "Mobile Money",
  card: "Card",
  split: "Split bill",
};

export const SERVICE_CHARGE_RATE = 0.1;

export type PaymentStatus = "unpaid" | "partial" | "paid" | "split";

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: "Payment pending",
  partial: "Part paid",
  paid: "Paid",
  split: "Split",
};

export function paymentMethodLabel(value: string | null | undefined) {
  if (!value) return "—";
  return PAYMENT_LABELS[value] ?? value;
}
