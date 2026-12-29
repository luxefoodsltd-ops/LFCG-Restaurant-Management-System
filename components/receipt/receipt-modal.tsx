"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ChefHat, Printer, X } from "lucide-react";
import type { LiveOrder } from "@/components/providers/orders-provider";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { paymentMethodLabel } from "@/lib/payments";
import { deliveryBowlLabel } from "@/lib/delivery-bowl";

export function ReceiptModal({
  order,
  open,
  onClose,
}: {
  order: LiveOrder | null;
  open: boolean;
  onClose: () => void;
}) {
  const { restaurant } = usePanelUser();
  const { activeBusiness } = useActiveBusiness();
  const [variant, setVariant] = useState<"customer" | "kitchen">("customer");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setVariant("customer");
  }, [open, order]);

  if (!open || !order || !mounted) return null;

  const storeName = activeBusiness?.name ?? restaurant?.name ?? "Luxe Foods Limited";
  const storeAddress = activeBusiness?.address ?? restaurant?.address ?? "";
  const storeCity = restaurant?.city ?? "";
  const storePhone = activeBusiness?.phone ?? restaurant?.phone ?? null;
  const storeLogo = activeBusiness?.logoUrl ?? restaurant?.logoUrl ?? null;

  const printKitchen = () => {
    setVariant("kitchen");
    setTimeout(() => {
      window.print();
      setVariant("customer");
    }, 50);
  };

  const printReceipt = () => {
    setVariant("customer");
    setTimeout(() => {
      window.print();
    }, 50);
  };

  return createPortal(
    <div className="receipt-print-root fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4">
      <div className="receipt-card flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-border bg-surface shadow-xl sm:max-w-sm sm:rounded-2xl">
        <div className="no-print flex items-center justify-between border-b border-border px-5 py-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Receipt</h2>
            <p className="text-xs text-muted">{order.code}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1 text-muted hover:bg-background hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="receipt-scroll flex-1 overflow-y-auto px-5 py-4">
          <div id="print-area" className="mx-auto w-full max-w-[320px] font-mono text-[12px] leading-relaxed text-foreground">
            {variant === "kitchen" ? (
              <>
                <div className="text-center">
                  {storeLogo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={storeLogo}
                      alt=""
                      className="mx-auto mb-2 h-10 w-10 object-contain"
                    />
                  ) : null}
                  <p className="text-sm font-bold uppercase tracking-wide">{storeName}</p>
                  <p className="text-base font-bold uppercase tracking-widest">Kitchen Ticket</p>
                </div>

                <div className="my-3 border-t border-dashed border-border" />

                <div className="flex justify-between">
                  <span>Order</span>
                  <span className="font-semibold">{order.code}</span>
                </div>
                <div className="flex justify-between">
                  <span>Date</span>
                  <span>{formatDateTime(order.createdAt)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Channel</span>
                  <span className="capitalize">{order.channel}</span>
                </div>
                <div className="flex justify-between">
                  <span>Served by</span>
                  <span>{order.createdByName ?? "Guest (QR)"}</span>
                </div>
                {order.tableLabel ? (
                  <div className="flex justify-between">
                    <span>Table</span>
                    <span>{order.tableLabel}</span>
                  </div>
                ) : null}
                {order.customerName ? (
                  <div className="flex justify-between">
                    <span>Customer</span>
                    <span>{order.customerName}</span>
                  </div>
                ) : null}
                {order.preparationNote ? (
                  <div className="flex justify-between gap-2">
                    <span>Preparation</span>
                    <span className="text-right">{order.preparationNote}</span>
                  </div>
                ) : null}

                <div className="my-3 border-t border-dashed border-border" />

                <div className="space-y-1">
                  {order.items.length === 0 ? (
                    <p className="text-muted">No items</p>
                  ) : (
                    order.items.map((item) => (
                      <div key={item.id} className="flex justify-between gap-2">
                        <span className="min-w-0">
                          {item.quantity} × {item.name}
                        </span>
                        <span className="shrink-0">
                          {formatCurrency(item.lineTotal)}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <div className="my-3 border-t border-dashed border-border" />

                <p className="text-center text-[11px] text-muted">Kitchen copy</p>
              </>
            ) : (
              <>
                <div className="text-center">
              {storeLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={storeLogo}
                  alt=""
                  className="mx-auto mb-2 h-10 w-10 object-contain"
                />
              ) : null}
              <p className="text-sm font-bold uppercase tracking-wide">{storeName}</p>
              {storeAddress ? (
                <p className="text-[11px] text-muted">{storeAddress}</p>
              ) : null}
              {storeCity ? (
                <p className="text-[11px] text-muted">{storeCity}</p>
              ) : null}
              {storePhone ? (
                <p className="text-[11px] text-muted">Tel: {storePhone}</p>
              ) : null}
            </div>

            <div className="my-3 border-t border-dashed border-border" />

            <div className="flex justify-between">
              <span>Receipt</span>
              <span className="font-semibold">{order.code}</span>
            </div>
            <div className="flex justify-between">
              <span>Date</span>
              <span>{formatDateTime(order.createdAt)}</span>
            </div>
            <div className="flex justify-between">
              <span>Channel</span>
              <span className="capitalize">{order.channel}</span>
            </div>
            <div className="flex justify-between">
              <span>Served by</span>
              <span>{order.createdByName ?? "Guest (QR)"}</span>
            </div>
            {order.tableLabel ? (
              <div className="flex justify-between">
                <span>Table</span>
                <span>{order.tableLabel}</span>
              </div>
            ) : null}
            {order.customerName ? (
              <div className="flex justify-between">
                <span>Customer</span>
                <span>{order.customerName}</span>
              </div>
            ) : null}
            {order.preparationNote ? (
              <div className="flex justify-between gap-2">
                <span>Preparation</span>
                <span className="text-right">{order.preparationNote}</span>
              </div>
            ) : null}
            {order.source === "qr" ? (
              <div className="flex justify-between">
                <span>Source</span>
                <span>Guest QR</span>
              </div>
            ) : null}

            <div className="my-3 border-t border-dashed border-border" />

            <div className="space-y-1">
              {order.items.length === 0 ? (
                <p className="text-muted">No items</p>
              ) : (
                order.items.map((item) => (
                  <div key={item.id} className="flex justify-between gap-2">
                    <span className="min-w-0">
                      {item.quantity} × {item.name}
                    </span>
                    <span className="shrink-0">{formatCurrency(item.lineTotal)}</span>
                  </div>
                ))
              )}
            </div>

            <div className="my-3 border-t border-dashed border-border" />

            <div className="space-y-1">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatCurrency(order.subtotal)}</span>
              </div>
              {order.serviceCharge > 0 ? (
                <div className="flex justify-between">
                  <span>Service charge</span>
                  <span>{formatCurrency(order.serviceCharge)}</span>
                </div>
              ) : null}
              {order.deliveryBowl > 0 ? (
                <div className="flex justify-between">
                  <span>{deliveryBowlLabel()}</span>
                  <span>{formatCurrency(order.deliveryBowl)}</span>
                </div>
              ) : null}
              {order.discount > 0 ? (
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>-{formatCurrency(order.discount)}</span>
                </div>
              ) : null}
              <div className="flex justify-between text-sm font-bold">
                <span>TOTAL</span>
                <span>{formatCurrency(order.total)}</span>
              </div>
            </div>

            <div className="my-3 border-t border-dashed border-border" />

            <div className="space-y-1">
              <div className="flex justify-between">
                <span>Payment</span>
                <span>{paymentMethodLabel(order.paymentType)}</span>
              </div>
              {order.amountPaid > 0 ? (
                <div className="flex justify-between">
                  <span>Paid</span>
                  <span>{formatCurrency(order.amountPaid)}</span>
                </div>
              ) : null}
              {order.changeDue > 0 ? (
                <div className="flex justify-between">
                  <span>Change</span>
                  <span>{formatCurrency(order.changeDue)}</span>
                </div>
              ) : null}
              {order.paymentStatus !== "paid" ? (
                <div className="flex justify-between font-semibold">
                  <span>Status</span>
                  <span className="uppercase">{order.paymentStatus}</span>
                </div>
              ) : null}
            </div>

            <div className="my-3 border-t border-dashed border-border" />

            <p className="text-center text-[11px] font-bold leading-snug">
              Quick Notice: This is not a fast food joint, so please wait a few
              minutes while your food is being prepared.
            </p>

            <p className="mt-2 text-center text-[11px] text-muted">
              Thank you for dining with us!
            </p>
            <p className="text-center text-[11px] text-muted">{storeName}</p>
              </>
            )}
          </div>
        </div>

        <div className="no-print flex justify-end gap-2 border-t border-border px-5 py-3">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="outline" onClick={printKitchen}>
            <ChefHat className="h-4 w-4" />
            Print kitchen
          </Button>
          <Button onClick={printReceipt}>
            <Printer className="h-4 w-4" />
            Print receipt
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
