"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createClient } from "@/lib/supabase/client";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { playNotificationSound, primeNotificationSound } from "@/lib/notification-sound";
import { formatCurrency } from "@/lib/format";
import type { PaymentMethod } from "@/lib/payments";

export type OrderStatus =
  | "new"
  | "preparing"
  | "ready"
  | "served"
  | "completed"
  | "cancelled";

/**
 * A finished order is final: it can no longer be recalled (moved back to an
 * earlier status) or cancelled. `served` may only advance to `completed`.
 */
export function isOrderLocked(status: OrderStatus) {
  return status === "served" || status === "completed" || status === "cancelled";
}

/** The statuses that a locked order may still move to. */
export function allowedStatusesFor(status: OrderStatus): OrderStatus[] {
  if (status === "served") return ["served", "completed"];
  if (status === "completed" || status === "cancelled") return [status];
  return ["new", "preparing", "ready", "served", "completed", "cancelled"];
}

export type OrderItem = {
  id: string;
  /** The menu item this line was sold from (null for ad-hoc/manual lines). */
  menuItemId: string | null;
  name: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  /** Per-line instruction, e.g. the chosen side for a platter. */
  note: string | null;
};

export type LiveOrder = {
  id: string;
  code: string;
  customerName: string | null;
  createdByName: string | null;
  businessId: string | null;
  channel: string;
  status: OrderStatus;
  subtotal: number;
  discount: number;
  tax: number;
  serviceCharge: number;
  deliveryBowl: number;
  total: number;
  tableLabel: string | null;
  /** Chosen method of preparation, e.g. "No salt, No onions". */
  preparationNote: string | null;
  createdAt: string;
  completedAt: string | null;
  source: string;
  isSplit: boolean;
  paymentStatus: string;
  paymentType: string | null;
  amountPaid: number;
  changeDue: number;
  items: OrderItem[];
};

export type AppNotification = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
};

export type CreateOrderInput = {
  channel?: string;
  tableLabel?: string | null;
  /** Absolute service charge to add (already resolved from the settings). */
  serviceCharge?: number;
  /** Absolute takeaway delivery bowl charge to add (already resolved). */
  deliveryBowl?: number;
  /** Chosen method of preparation, e.g. "No salt, No onions". */
  preparationNote?: string | null;
  source?: string;
  createdByName?: string | null;
  paymentType?: PaymentMethod | null;
  paymentStatus?: string;
  amountPaid?: number;
  changeDue?: number;
  items: {
    menuItemId?: string | null;
    name: string;
    quantity: number;
    unitPrice: number;
    note?: string | null;
  }[];
};

export type CompletePaymentInput = {
  paymentType: PaymentMethod | "split";
  amountPaid: number;
  changeDue?: number;
};

export type SplitShare = {
  guestLabel: string;
  amount: number;
  paymentType?: PaymentMethod | null;
  isPaid: boolean;
};

type OrdersContextValue = {
  orders: LiveOrder[];
  loading: boolean;
  createOrder: (input: CreateOrderInput) => Promise<LiveOrder | null>;
  updateOrderStatus: (id: string, status: OrderStatus) => Promise<void>;
  completePayment: (id: string, input: CompletePaymentInput) => Promise<boolean>;
  saveSplitBill: (
    id: string,
    guestCount: number,
    shares: SplitShare[],
    setOrderSplit?: boolean,
  ) => Promise<boolean>;
  notifications: AppNotification[];
  unreadCount: number;
  /** New orders not yet attended to or viewed (drives the sidebar badge). */
  unattendedCount: number;
  /** Marks all currently-new orders as seen, clearing the badge. */
  markOrdersAttended: () => void;
  markAllRead: () => void;
  dismissNotification: (id: string) => void;
  clearNotifications: () => void;
};

const OrdersContext = createContext<OrdersContextValue>({
  orders: [],
  loading: true,
  createOrder: async () => null,
  updateOrderStatus: async () => {},
  completePayment: async () => false,
  saveSplitBill: async () => false,
  notifications: [],
  unreadCount: 0,
  unattendedCount: 0,
  markOrdersAttended: () => {},
  markAllRead: () => {},
  dismissNotification: () => {},
  clearNotifications: () => {},
});

export type OrderRow = {
  id: string;
  code: string;
  channel: string;
  status: OrderStatus;
  subtotal: number | string | null;
  discount: number | string | null;
  tax: number | string | null;
  service_charge: number | string | null;
  delivery_bowl_charge: number | string | null;
  total: number | string | null;
  table_label: string | null;
  preparation_note: string | null;
  created_at: string;
  completed_at: string | null;
  created_by_name: string | null;
  business_id: string | null;
  source: string | null;
  is_split: boolean | null;
  payment_status: string | null;
  payment_type: string | null;
  amount_paid: number | string | null;
  change_due: number | string | null;
  customers?: { full_name: string | null } | null;
  order_items?: {
    id: string;
    menu_item_id: string | null;
    name: string;
    quantity: number;
    unit_price: number | string | null;
    line_total: number | string | null;
    note: string | null;
  }[];
};

function toNumber(value: number | string | null | undefined) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : 0;
}

export function mapOrder(row: OrderRow): LiveOrder {
  return {
    id: row.id,
    code: row.code,
    customerName: row.customers?.full_name ?? null,
    createdByName: row.created_by_name ?? null,
    businessId: row.business_id ?? null,
    channel: row.channel,
    status: row.status,
    subtotal: toNumber(row.subtotal),
    discount: toNumber(row.discount),
    tax: toNumber(row.tax),
    serviceCharge: toNumber(row.service_charge),
    deliveryBowl: toNumber(row.delivery_bowl_charge),
    total: toNumber(row.total),
    tableLabel: row.table_label,
    preparationNote: row.preparation_note ?? null,
    createdAt: row.created_at,
    completedAt: row.completed_at ?? null,
    source: row.source ?? "pos",
    isSplit: Boolean(row.is_split),
    paymentStatus: row.payment_status ?? "unpaid",
    paymentType: row.payment_type,
    amountPaid: toNumber(row.amount_paid),
    changeDue: toNumber(row.change_due),
    items: (row.order_items ?? []).map((item) => ({
      id: item.id,
      menuItemId: item.menu_item_id ?? null,
      name: item.name,
      quantity: item.quantity,
      unitPrice: toNumber(item.unit_price),
      lineTotal: toNumber(item.line_total),
      note: item.note ?? null,
    })),
  };
}

export const ORDER_SELECT =
  "id, code, channel, status, subtotal, discount, tax, service_charge, delivery_bowl_charge, total, table_label, preparation_note, created_at, completed_at, created_by_name, business_id, source, is_split, payment_status, payment_type, amount_paid, change_due, customers(full_name), order_items(id, menu_item_id, name, quantity, unit_price, line_total, note)";

export function OrdersProvider({ children }: { children: ReactNode }) {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const { toast } = useToast();
  const supabase = useMemo(() => createClient(), []);

  const [orders, setOrders] = useState<LiveOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [seenOrderIds, setSeenOrderIds] = useState<Set<string>>(() => new Set());

  const ordersRef = useRef<LiveOrder[]>([]);
  ordersRef.current = orders;

  const selfCreated = useRef<Set<string>>(new Set());
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const load = useCallback(async () => {
    if (!restaurantId) return;
    let query = supabase
      .from("orders")
      .select(ORDER_SELECT)
      .eq("restaurant_id", restaurantId);
    if (activeBusinessId) query = query.eq("business_id", activeBusinessId);
    const { data, error } = await query.order("created_at", { ascending: false });
    if (error) {
      setLoading(false);
      return;
    }
    setOrders(((data ?? []) as unknown as OrderRow[]).map(mapOrder));
    setLoading(false);
  }, [supabase, restaurantId, activeBusinessId]);

  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  // Unlock the audio context on the first user gesture so order alerts can ring.
  useEffect(() => {
    const unlock = () => primeNotificationSound();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    if (!restaurantId) return;
    const filter = activeBusinessId
      ? `business_id=eq.${activeBusinessId}`
      : `restaurant_id=eq.${restaurantId}`;
    const channel = supabase
      .channel(`orders-stream:${activeBusinessId ?? restaurantId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "orders", filter },
        (payload) => {
          const row = payload.new as {
            id: string;
            code: string;
            total: number | string | null;
            channel: string;
            source: string | null;
          };
          const selfCreatedOrder = selfCreated.current.has(row.id);
          const total = toNumber(row.total);
          const fromQr = row.source === "qr";
          setNotifications((prev) =>
            [
              {
                id: row.id,
                title: fromQr ? "New QR order (unpaid)" : "New order received",
                body: `${row.code} · ${formatCurrency(total)} · ${row.channel}${
                  fromQr ? " · needs payment" : ""
                }`,
                createdAt: new Date().toISOString(),
                read: false,
              },
              ...prev,
            ].slice(0, 40),
          );
          // Every panel rings for a new order. The terminal that created the
          // order already shows its own success toast, so skip the duplicate.
          playNotificationSound();
          if (!selfCreatedOrder) {
            toastRef.current(
              fromQr
                ? `QR order ${row.code} received — payment pending`
                : `New order ${row.code} received`,
              "info",
            );
          }
          void loadRef.current();
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "order_items", filter },
        () => {
          void loadRef.current();
        },
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "orders", filter },
        () => {
          void loadRef.current();
        },
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "orders", filter },
        () => {
          void loadRef.current();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, restaurantId, activeBusinessId]);

  const saveReceipt = useCallback(
    async (orderId: string, receiptNo: string) => {
      if (!restaurantId) return;
      await supabase
        .from("receipts")
        .insert({
          restaurant_id: restaurantId,
          business_id: activeBusinessId ?? null,
          order_id: orderId,
          receipt_no: receiptNo,
        })
        .then(
          () => undefined,
          () => undefined,
        );
    },
    [supabase, restaurantId, activeBusinessId],
  );

  const createOrder = useCallback<OrdersContextValue["createOrder"]>(
    async (input) => {
      if (!restaurantId) {
        toastRef.current("No restaurant context — please sign in again.", "danger");
        return null;
      }
      if (input.items.length === 0) return null;

      const subtotal = input.items.reduce(
        (sum, item) => sum + item.quantity * item.unitPrice,
        0,
      );
      const serviceCharge = Math.max(0, input.serviceCharge ?? 0);
      const deliveryBowl = Math.max(0, input.deliveryBowl ?? 0);
      const total = subtotal + serviceCharge + deliveryBowl;
      const code = `#${String(Date.now()).slice(-6)}`;

      const { data: order, error } = await supabase
        .from("orders")
        .insert({
          restaurant_id: restaurantId,
          business_id: activeBusinessId ?? null,
          code,
          channel: input.channel ?? "dine-in",
          status: "new",
          subtotal,
          service_charge: serviceCharge,
          delivery_bowl_charge: deliveryBowl,
          total,
          table_label: input.tableLabel ?? null,
          preparation_note: input.preparationNote ?? null,
          source: input.source ?? "pos",
          created_by_name: input.createdByName ?? null,
          payment_status: input.paymentStatus ?? "unpaid",
          payment_type: input.paymentType ?? null,
          amount_paid: input.amountPaid ?? 0,
          change_due: input.changeDue ?? 0,
        })
        .select("id")
        .single();

      if (error || !order) {
        toastRef.current(error?.message ?? "Could not create order.", "danger");
        return null;
      }

      selfCreated.current.add(order.id as string);

      const { error: itemsError } = await supabase.from("order_items").insert(
        input.items.map((item) => ({
          restaurant_id: restaurantId,
          business_id: activeBusinessId ?? null,
          order_id: order.id,
          menu_item_id: item.menuItemId ?? null,
          name: item.name,
          quantity: item.quantity,
          unit_price: item.unitPrice,
          line_total: item.quantity * item.unitPrice,
          note: item.note ?? null,
        })),
      );

      if (itemsError) {
        toastRef.current(itemsError.message, "danger");
      }

      await saveReceipt(order.id as string, code);
      await loadRef.current();

      return {
        id: order.id as string,
        code,
        customerName: null,
        createdByName: input.createdByName ?? null,
        businessId: activeBusinessId ?? null,
        channel: input.channel ?? "dine-in",
        status: "new",
        subtotal,
        discount: 0,
        tax: 0,
        serviceCharge,
        deliveryBowl,
        total,
        tableLabel: input.tableLabel ?? null,
        preparationNote: input.preparationNote ?? null,
        createdAt: new Date().toISOString(),
        completedAt: null,
        source: input.source ?? "pos",
        isSplit: false,
        paymentStatus: input.paymentStatus ?? "unpaid",
        paymentType: input.paymentType ?? null,
        amountPaid: input.amountPaid ?? 0,
        changeDue: input.changeDue ?? 0,
        items: input.items.map((item, index) => ({
          id: `${order.id}-${index}`,
          menuItemId: item.menuItemId ?? null,
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          lineTotal: item.quantity * item.unitPrice,
          note: item.note ?? null,
        })),
      };
    },
    [supabase, restaurantId, saveReceipt, activeBusinessId],
  );

  const updateOrderStatus = useCallback<OrdersContextValue["updateOrderStatus"]>(
    async (id, status) => {
      const current = ordersRef.current.find((order) => order.id === id);
      if (current && isOrderLocked(current.status) && status !== current.status) {
        const forwardOnly = current.status === "served" && status === "completed";
        if (!forwardOnly) {
          toastRef.current(
            `This order is ${current.status} and can no longer be recalled or cancelled.`,
            "danger",
          );
          return;
        }
      }
      const { error } = await supabase
        .from("orders")
        .update({ status })
        .eq("id", id);
      if (error) {
        toastRef.current(error.message, "danger");
        return;
      }
      setOrders((prev) =>
        prev.map((order) => (order.id === id ? { ...order, status } : order)),
      );
    },
    [supabase],
  );

  const completePayment = useCallback<OrdersContextValue["completePayment"]>(
    async (id, input) => {
      const paid = input.paymentType === "split" ? "split" : "paid";
      const { error } = await supabase
        .from("orders")
        .update({
          payment_status: paid,
          payment_type: input.paymentType,
          amount_paid: input.amountPaid,
          change_due: input.changeDue ?? 0,
        })
        .eq("id", id);
      if (error) {
        toastRef.current(error.message, "danger");
        return false;
      }
      setOrders((prev) =>
        prev.map((order) =>
          order.id === id
            ? {
                ...order,
                paymentStatus: paid,
                paymentType: input.paymentType,
                amountPaid: input.amountPaid,
                changeDue: input.changeDue ?? 0,
              }
            : order,
        ),
      );
      return true;
    },
    [supabase],
  );

  const saveSplitBill = useCallback<OrdersContextValue["saveSplitBill"]>(
    async (id, guestCount, shares, setOrderSplit = true) => {
      if (!restaurantId) return false;

      // Replace any previous split for this order.
      const { data: existing } = await supabase
        .from("bill_splits")
        .select("id")
        .eq("order_id", id);
      for (const split of existing ?? []) {
        await supabase.from("bill_split_shares").delete().eq("split_id", (split as { id: string }).id);
        await supabase.from("bill_splits").delete().eq("id", (split as { id: string }).id);
      }

      const { data: split, error: splitError } = await supabase
        .from("bill_splits")
        .insert({
          restaurant_id: restaurantId,
          business_id: activeBusinessId ?? null,
          order_id: id,
          guest_count: guestCount,
        })
        .select("id")
        .single();

      if (splitError || !split) {
        toastRef.current(splitError?.message ?? "Could not save split bill.", "danger");
        return false;
      }

      const { error: sharesError } = await supabase.from("bill_split_shares").insert(
        shares.map((share) => ({
          restaurant_id: restaurantId,
          business_id: activeBusinessId ?? null,
          split_id: split.id,
          guest_label: share.guestLabel,
          amount: share.amount,
          payment_type: share.paymentType ?? null,
          is_paid: share.isPaid,
        })),
      );
      if (sharesError) {
        toastRef.current(sharesError.message, "danger");
        return false;
      }

      if (setOrderSplit) {
        const splitPaid = shares.length > 0 && shares.every((s) => s.isPaid);
        await supabase
          .from("orders")
          .update({
            is_split: true,
            payment_status: splitPaid ? "paid" : "split",
            payment_type: "split",
          })
          .eq("id", id);
      }

      await loadRef.current();
      return true;
    },
    [supabase, restaurantId],
  );

  const markAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
  }, []);

  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearNotifications = useCallback(() => setNotifications([]), []);

  // Viewing the orders/kitchen screens acknowledges every currently-new order.
  const markOrdersAttended = useCallback(() => {
    setSeenOrderIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (const order of ordersRef.current) {
        if (order.status === "new" && !next.has(order.id)) {
          next.add(order.id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, []);

  const unreadCount = notifications.filter((item) => !item.read).length;
  const unattendedCount = orders.filter(
    (order) => order.status === "new" && !seenOrderIds.has(order.id),
  ).length;

  const value = useMemo<OrdersContextValue>(
    () => ({
      orders,
      loading,
      createOrder,
      updateOrderStatus,
      completePayment,
      saveSplitBill,
      notifications,
      unreadCount,
      unattendedCount,
      markOrdersAttended,
      markAllRead,
      dismissNotification,
      clearNotifications,
    }),
    [
      orders,
      loading,
      createOrder,
      updateOrderStatus,
      completePayment,
      saveSplitBill,
      notifications,
      unreadCount,
      unattendedCount,
      markOrdersAttended,
      markAllRead,
      dismissNotification,
      clearNotifications,
    ],
  );

  return <OrdersContext.Provider value={value}>{children}</OrdersContext.Provider>;
}

export function useOrders() {
  return useContext(OrdersContext);
}
