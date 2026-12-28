"use client";

import { useEffect, useMemo, useState } from "react";
import { Minus, Plus, Receipt, Users, SplitSquareHorizontal } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label, Select } from "@/components/ui/input";
import { useOrders } from "@/components/providers/orders-provider";
import { useToast } from "@/components/providers/toast-provider";
import { formatCurrency } from "@/lib/format";
import { PAYMENT_METHODS, type PaymentMethod } from "@/lib/payments";
import { deliveryBowlLabel } from "@/lib/delivery-bowl";
import { cn } from "@/lib/utils";

const MAX_GUESTS = 10;
const MIN_GUESTS = 2;

export default function SplitBillPage() {
  const { orders, saveSplitBill } = useOrders();
  const { toast } = useToast();

  const splittableOrders = useMemo(
    () => orders.filter((order) => order.status !== "cancelled" && order.items.length > 0),
    [orders],
  );

  const [selectedId, setSelectedId] = useState<string>("");
  const [guestCount, setGuestCount] = useState(2);
  const [assignment, setAssignment] = useState<Record<string, number>>({});
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [paid, setPaid] = useState<boolean[]>([]);
  const [saving, setSaving] = useState(false);

  const order = useMemo(
    () => splittableOrders.find((item) => item.id === selectedId) ?? null,
    [splittableOrders, selectedId],
  );

  // Default to the most recent order and reset the split whenever it changes.
  useEffect(() => {
    if (!selectedId && splittableOrders.length > 0) {
      setSelectedId(splittableOrders[0].id);
    }
  }, [selectedId, splittableOrders]);

  useEffect(() => {
    if (!order) return;
    setGuestCount(2);
    setMethods(["cash", "cash"]);
    setPaid([false, false]);
    setAssignment(
      Object.fromEntries(order.items.map((item) => [item.id, 0])) as Record<
        string,
        number
      >,
    );
  }, [order]);

  const guests = useMemo(
    () => Array.from({ length: guestCount }, (_, index) => index),
    [guestCount],
  );

  const subtotal = order
    ? order.items.reduce((sum, item) => sum + item.lineTotal, 0)
    : 0;
  const orderTotal = order?.total ?? 0;
  const serviceCharge = order?.serviceCharge ?? 0;
  const deliveryBowl = order?.deliveryBowl ?? 0;
  const otherCharges = Math.max(
    0,
    orderTotal - subtotal - serviceCharge - deliveryBowl,
  );

  const perGuest = useMemo(
    () =>
      guests.map((guest) => {
        const lines = order
          ? order.items.filter((item) => (assignment[item.id] ?? 0) === guest)
          : [];
        const sub = lines.reduce((sum, item) => sum + item.lineTotal, 0);
        const total = subtotal > 0 ? orderTotal * (sub / subtotal) : 0;
        return { guest, lines, sub, total };
      }),
    [guests, order, assignment, subtotal, orderTotal],
  );

  function changeGuestCount(delta: number) {
    const next = Math.min(MAX_GUESTS, Math.max(MIN_GUESTS, guestCount + delta));
    if (next === guestCount) return;
    setGuestCount(next);
    setMethods((prev) =>
      Array.from({ length: next }, (_, i) => prev[i] ?? "cash"),
    );
    setPaid((prev) => Array.from({ length: next }, (_, i) => prev[i] ?? false));
    setAssignment((prev) => {
      const updated: Record<string, number> = {};
      for (const [key, value] of Object.entries(prev)) {
        updated[key] = value >= next ? 0 : value;
      }
      return updated;
    });
  }

  function assign(lineId: string, guest: number) {
    setAssignment((prev) => ({ ...prev, [lineId]: guest }));
  }

  function setGuestMethod(guest: number, method: PaymentMethod) {
    setMethods((prev) => prev.map((item, i) => (i === guest ? method : item)));
  }

  function toggleGuestPaid(guest: number, value: boolean) {
    setPaid((prev) => prev.map((item, i) => (i === guest ? value : item)));
  }

  async function save() {
    if (!order || saving) return;
    setSaving(true);
    const shares = perGuest.map(({ guest, total }) => ({
      guestLabel: `Guest ${guest + 1}`,
      amount: Math.round(total * 100) / 100,
      paymentType: paid[guest] ? methods[guest] : null,
      isPaid: paid[guest] ?? false,
    }));
    const ok = await saveSplitBill(order.id, guestCount, shares, true);
    setSaving(false);
    if (ok) {
      toast(`Split bill saved for ${order.code}`);
    }
  }

  const assignedTotal = perGuest.reduce((sum, entry) => sum + entry.sub, 0);
  const allAssigned = subtotal > 0 && Math.abs(assignedTotal - subtotal) < 0.01;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Split Bill"
        description="Divide a single order across guests, item by item, and settle each share separately."
        actions={
          order ? (
            <Badge tone="primary">
              {order.code}
              {order.tableLabel ? ` · ${order.tableLabel}` : ""}
            </Badge>
          ) : null
        }
      />

      {splittableOrders.length === 0 ? (
        <Card>
          <CardBody className="py-10 text-center text-sm text-muted">
            No orders available to split yet. Create an order in the POS first.
          </CardBody>
        </Card>
      ) : (
        <>
          <div className="max-w-sm">
            <Label htmlFor="split-order">Order</Label>
            <Select
              id="split-order"
              value={selectedId}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              {splittableOrders.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code}
                  {item.tableLabel ? ` · ${item.tableLabel}` : ""} ·{" "}
                  {formatCurrency(item.total)}
                  {item.isSplit ? " · split" : ""}
                </option>
              ))}
            </Select>
          </div>

          {order ? (
            <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Receipt className="h-4 w-4" />
                    Order items
                  </CardTitle>
                  <span className="text-sm text-muted">
                    Assign each line to a guest
                  </span>
                </CardHeader>
                <CardBody className="space-y-3">
                  {order.items.map((line) => (
                    <div
                      key={line.id}
                      className="flex flex-col gap-3 rounded-xl border border-border p-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">
                          {line.name}
                        </p>
                        <p className="text-xs text-muted">
                          {line.quantity} × {formatCurrency(line.unitPrice)} ={" "}
                          {formatCurrency(line.lineTotal)}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {guests.map((guest) => (
                          <button
                            key={guest}
                            type="button"
                            onClick={() => assign(line.id, guest)}
                            className={cn(
                              "h-7 w-9 rounded-lg border text-xs font-medium transition-colors",
                              (assignment[line.id] ?? 0) === guest
                                ? "border-primary bg-primary text-white"
                                : "border-border bg-surface text-muted hover:bg-background",
                            )}
                          >
                            G{guest + 1}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  {!allAssigned ? (
                    <p className="text-xs text-warning">
                      Some items are not yet assigned. Every line is assigned to a
                      guest by default.
                    </p>
                  ) : null}
                </CardBody>
              </Card>

              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="h-4 w-4" />
                      Guests
                    </CardTitle>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => changeGuestCount(-1)}
                        disabled={guestCount <= MIN_GUESTS}
                        aria-label="Fewer guests"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </Button>
                      <span className="w-6 text-center text-sm font-medium text-foreground">
                        {guestCount}
                      </span>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => changeGuestCount(1)}
                        disabled={guestCount >= MAX_GUESTS}
                        aria-label="More guests"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </CardHeader>
                  <CardBody className="space-y-3">
                    {perGuest.map(({ guest, lines, total }) => (
                      <div key={guest} className="rounded-xl border border-border p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary-light text-xs font-semibold text-primary">
                              {guest + 1}
                            </span>
                            Guest {guest + 1}
                          </span>
                          <span className="text-sm font-semibold text-foreground">
                            {formatCurrency(total)}
                          </span>
                        </div>
                        <div className="mt-2 space-y-1">
                          {lines.length === 0 ? (
                            <p className="text-xs text-muted">No items assigned</p>
                          ) : (
                            lines.map((line) => (
                              <p key={line.id} className="text-xs text-muted">
                                {line.quantity} × {line.name}
                              </p>
                            ))
                          )}
                        </div>
                        <div className="mt-3 grid grid-cols-[1fr_auto] items-center gap-2">
                          <Select
                            value={methods[guest] ?? "cash"}
                            onChange={(event) =>
                              setGuestMethod(
                                guest,
                                event.target.value as PaymentMethod,
                              )
                            }
                            className="h-9 text-xs"
                            aria-label={`Guest ${guest + 1} payment method`}
                          >
                            {PAYMENT_METHODS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </Select>
                          <label className="flex h-9 items-center gap-2 rounded-xl border border-border px-3 text-xs">
                            <input
                              type="checkbox"
                              checked={paid[guest] ?? false}
                              onChange={(event) =>
                                toggleGuestPaid(guest, event.target.checked)
                              }
                            />
                            Paid
                          </label>
                        </div>
                      </div>
                    ))}
                  </CardBody>
                </Card>

                <Card>
                  <CardBody className="space-y-2 text-sm">
                    <div className="flex justify-between text-muted">
                      <span>Subtotal</span>
                      <span>{formatCurrency(subtotal)}</span>
                    </div>
                    {serviceCharge > 0 ? (
                      <div className="flex justify-between text-muted">
                        <span>Service charge</span>
                        <span>{formatCurrency(serviceCharge)}</span>
                      </div>
                    ) : null}
                    {deliveryBowl > 0 ? (
                      <div className="flex justify-between text-muted">
                        <span>{deliveryBowlLabel()}</span>
                        <span>{formatCurrency(deliveryBowl)}</span>
                      </div>
                    ) : null}
                    {otherCharges > 0 ? (
                      <div className="flex justify-between text-muted">
                        <span>Other charges</span>
                        <span>{formatCurrency(otherCharges)}</span>
                      </div>
                    ) : null}
                    <div className="flex justify-between border-t border-border pt-2 text-base font-semibold text-foreground">
                      <span>Total</span>
                      <span>{formatCurrency(orderTotal)}</span>
                    </div>
                    <Button className="mt-2 w-full" onClick={save} disabled={saving}>
                      <SplitSquareHorizontal className="h-4 w-4" />
                      {saving ? "Saving…" : "Save split bill"}
                    </Button>
                  </CardBody>
                </Card>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
