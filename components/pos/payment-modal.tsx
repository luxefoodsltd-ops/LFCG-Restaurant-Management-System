"use client";

import { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { formatCurrency } from "@/lib/format";
import {
  PAYMENT_METHODS,
  type PaymentMethod,
} from "@/lib/payments";

export type PaymentResult = {
  paymentType: PaymentMethod | "split";
  amountPaid: number;
  changeDue: number;
  split?: {
    guestCount: number;
    shares: { guestLabel: string; amount: number; paymentType: PaymentMethod | null; isPaid: boolean }[];
  };
};

type SplitGuest = {
  amount: string;
  method: PaymentMethod;
  paid: boolean;
};

export function PaymentModal({
  open,
  onClose,
  onConfirm,
  total,
  title = "Take payment",
  description,
  confirmLabel = "Confirm payment",
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (result: PaymentResult) => void | Promise<void>;
  total: number;
  title?: string;
  description?: string;
  confirmLabel?: string;
}) {
  const [method, setMethod] = useState<PaymentMethod | "split">("cash");
  const [amountPaid, setAmountPaid] = useState("");
  const [guestCount, setGuestCount] = useState(2);
  const [guests, setGuests] = useState<SplitGuest[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const splitEnabled = method === "split";

  // Reset the form whenever the modal is (re)opened.
  useEffect(() => {
    if (!open) return;
    setMethod("cash");
    setAmountPaid(total > 0 ? String(total.toFixed(2)) : "");
    setGuestCount(2);
    setSubmitting(false);
    setGuests(
      Array.from({ length: 2 }, () => ({
        amount: (total / 2).toFixed(2),
        method: "cash" as PaymentMethod,
        paid: false,
      })),
    );
  }, [open, total]);

  function resizeGuests(count: number) {
    const next = Math.min(10, Math.max(2, count));
    setGuestCount(next);
    const share = total / next;
    setGuests((prev) =>
      Array.from({ length: next }, (_, index) => {
        const existing = prev[index];
        return existing
          ? { ...existing, amount: share.toFixed(2) }
          : { amount: share.toFixed(2), method: "cash" as PaymentMethod, paid: false };
      }),
    );
  }

  function updateGuest(index: number, patch: Partial<SplitGuest>) {
    setGuests((prev) =>
      prev.map((guest, i) => (i === index ? { ...guest, ...patch } : guest)),
    );
  }

  const paidNumber = Number(amountPaid) || 0;
  const changeDue = Math.max(0, paidNumber - total);
  const shortfall = paidNumber < total;

  const splitAssigned = useMemo(
    () => guests.reduce((sum, guest) => sum + (Number(guest.amount) || 0), 0),
    [guests],
  );

  async function submit() {
    if (submitting) return;
    setSubmitting(true);
    if (splitEnabled) {
      await onConfirm({
        paymentType: "split",
        amountPaid: guests.reduce(
          (sum, guest) => sum + (guest.paid ? Number(guest.amount) || 0 : 0),
          0,
        ),
        changeDue: 0,
        split: {
          guestCount,
          shares: guests.map((guest, index) => ({
            guestLabel: `Guest ${index + 1}`,
            amount: Number(guest.amount) || 0,
            paymentType: guest.method,
            isPaid: guest.paid,
          })),
        },
      });
    } else {
      await onConfirm({
        paymentType: method,
        amountPaid: paidNumber,
        changeDue,
      });
    }
    setSubmitting(false);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description ?? "Record payment before completing the order."}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={submitting}>
            {submitting ? "Saving…" : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="rounded-xl border border-border bg-background px-4 py-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted">Amount due</span>
            <span className="text-lg font-semibold text-foreground">
              {formatCurrency(total)}
            </span>
          </div>
        </div>

        <Field label="Payment method">
          <Select
            value={method}
            onChange={(event) => setMethod(event.target.value as PaymentMethod | "split")}
          >
            {PAYMENT_METHODS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
            <option value="split">Split bill</option>
          </Select>
        </Field>

        {!splitEnabled ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Amount paid">
              <Input
                type="number"
                step="0.01"
                min="0"
                value={amountPaid}
                onChange={(event) => setAmountPaid(event.target.value)}
                placeholder="0.00"
              />
            </Field>
            <Field label="Change due">
              <Input readOnly value={changeDue.toFixed(2)} className="bg-background" />
            </Field>
            {shortfall ? (
              <p className="sm:col-span-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-warning">
                Amount paid is less than the total. The order will be saved as part-paid.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-foreground">Split between</span>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => resizeGuests(guestCount - 1)}
                  disabled={guestCount <= 2}
                >
                  −
                </Button>
                <span className="w-8 text-center text-sm font-medium">{guestCount}</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => resizeGuests(guestCount + 1)}
                  disabled={guestCount >= 10}
                >
                  +
                </Button>
              </div>
            </div>

            {guests.map((guest, index) => (
              <div
                key={index}
                className="grid grid-cols-[1fr_auto_auto] items-end gap-2 rounded-xl border border-border p-2"
              >
                <div>
                  <p className="mb-1 text-xs text-muted">Guest {index + 1} amount</p>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={guest.amount}
                    onChange={(event) =>
                      updateGuest(index, { amount: event.target.value })
                    }
                  />
                </div>
                <Select
                  value={guest.method}
                  className="h-10 w-36"
                  onChange={(event) =>
                    updateGuest(index, { method: event.target.value as PaymentMethod })
                  }
                  aria-label={`Guest ${index + 1} payment method`}
                >
                  {PAYMENT_METHODS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
                <label className="flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-xs">
                  <input
                    type="checkbox"
                    checked={guest.paid}
                    onChange={(event) =>
                      updateGuest(index, { paid: event.target.checked })
                    }
                  />
                  Paid
                </label>
              </div>
            ))}

            <p
              className={
                Math.abs(splitAssigned - total) < 1
                  ? "text-xs text-muted"
                  : "text-xs text-warning"
              }
            >
              Assigned {formatCurrency(splitAssigned)} of {formatCurrency(total)}
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}
