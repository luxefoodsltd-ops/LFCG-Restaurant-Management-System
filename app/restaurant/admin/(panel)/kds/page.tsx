"use client";

import { useEffect, useMemo } from "react";
import { ArrowLeft, ArrowRight, Clock, Flame } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  useOrders,
  isOrderLocked,
  type LiveOrder,
  type OrderStatus,
} from "@/components/providers/orders-provider";
import { cn } from "@/lib/utils";

const flow: OrderStatus[] = ["new", "preparing", "ready", "served"];

const columns: { key: OrderStatus; label: string; accent: string }[] = [
  { key: "new", label: "New", accent: "bg-blue-500" },
  { key: "preparing", label: "Preparing", accent: "bg-amber-500" },
  { key: "ready", label: "Ready", accent: "bg-primary" },
  { key: "served", label: "Served", accent: "bg-muted" },
];

function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function minutesSince(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  return Math.max(0, Math.round(diff / 60000));
}

export default function KdsPage() {
  const { orders, updateOrderStatus, markOrdersAttended } = useOrders();

  const tickets = useMemo(
    () => orders.filter((order) => flow.includes(order.status)),
    [orders],
  );

  // Viewing the kitchen display acknowledges every currently-new order.
  useEffect(() => {
    markOrdersAttended();
  }, [orders, markOrdersAttended]);

  function move(order: LiveOrder, direction: 1 | -1) {
    // Served / completed orders are final — they can no longer be recalled.
    if (isOrderLocked(order.status)) return;
    const index = flow.indexOf(order.status) + direction;
    const clamped = Math.min(flow.length - 1, Math.max(0, index));
    void updateOrderStatus(order.id, flow[clamped]);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Kitchen Display"
        description="Live tickets streaming from new orders through preparation to service."
        actions={
          <div className="flex items-center gap-2">
            <Badge tone="warning">
              <Flame className="h-3.5 w-3.5" />
              {tickets.length} tickets
            </Badge>
          </div>
        }
      />

      <div className="grid gap-4 lg:grid-cols-4">
        {columns.map((column) => {
          const columnTickets = tickets.filter(
            (ticket) => ticket.status === column.key,
          );
          return (
            <div key={column.key} className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-3 shadow-sm">
                <div className="flex items-center gap-2">
                  <span className={cn("h-2.5 w-2.5 rounded-full", column.accent)} />
                  <span className="text-sm font-semibold text-foreground">
                    {column.label}
                  </span>
                </div>
                <Badge tone="neutral">{columnTickets.length}</Badge>
              </div>

              <div className="space-y-3">
                {columnTickets.map((ticket) => (
                  <div
                    key={ticket.id}
                    className="rounded-2xl border border-border bg-surface p-4 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {ticket.code}
                      </span>
                      <Badge tone="primary">
                        {ticket.tableLabel ?? titleCase(ticket.channel)}
                      </Badge>
                    </div>
                    <ul className="mt-3 space-y-1">
                      {ticket.items.map((item) => (
                        <li key={item.id} className="text-sm text-muted">
                          {item.name} x{item.quantity}
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 flex items-center gap-1 text-xs text-muted">
                      <Clock className="h-3.5 w-3.5" />
                      {minutesSince(ticket.createdAt)} min ago
                    </div>
                    <div className="mt-4 flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => move(ticket, -1)}
                        disabled={ticket.status === "new" || isOrderLocked(ticket.status)}
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Recall
                      </Button>
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={() => move(ticket, 1)}
                        disabled={ticket.status === "served"}
                      >
                        Advance
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}

                {columnTickets.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border px-4 py-8 text-center text-xs text-muted">
                    No tickets
                  </div>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
