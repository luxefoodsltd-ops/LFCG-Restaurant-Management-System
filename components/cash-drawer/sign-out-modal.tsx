"use client";

import { useEffect, useState } from "react";
import { Banknote, Smartphone } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { usePanelUser } from "@/components/providers/panel-user-provider";

export function CashDrawerSignOutModal({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (input: {
    cashAmount: number;
    mobileMoneyAmount: number;
    note: string;
  }) => Promise<void> | void;
}) {
  const { user } = usePanelUser();
  const [cash, setCash] = useState("");
  const [mobile, setMobile] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setCash("");
      setMobile("");
      setNote("");
      setError(null);
      setSaving(false);
    }
  }, [open]);

  async function handleConfirm() {
    const cashValue = Number(cash || 0);
    const mobileValue = Number(mobile || 0);
    if (!Number.isFinite(cashValue) || !Number.isFinite(mobileValue)) {
      setError("Enter valid amounts for cash and mobile money.");
      return;
    }
    setSaving(true);
    setError(null);
    await onConfirm({ cashAmount: cashValue, mobileMoneyAmount: mobileValue, note });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cash handover before sign out"
      description="Tell us what is left in the cash tray and mobile money so the next user knows what they are starting with."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void handleConfirm()} disabled={saving}>
            {saving ? "Saving…" : "Record & sign out"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-border bg-background p-3 text-xs text-muted">
          Signing out as{" "}
          <span className="font-medium text-foreground">{user?.fullName ?? "User"}</span>
          {user?.email ? ` (${user.email})` : ""}. This is recorded against your name.
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Money in cash tray">
            <div className="relative">
              <Banknote className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                className="pl-9"
                value={cash}
                onChange={(event) => setCash(event.target.value)}
                placeholder="0.00"
              />
            </div>
          </Field>
          <Field label="Mobile money float">
            <div className="relative">
              <Smartphone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                className="pl-9"
                value={mobile}
                onChange={(event) => setMobile(event.target.value)}
                placeholder="0.00"
              />
            </div>
          </Field>
        </div>

        <Field label="Note (optional)">
          <Input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="e.g. Left 20,000 in the drawer"
          />
        </Field>

        {error ? (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-danger">{error}</p>
        ) : null}
      </div>
    </Modal>
  );
}
