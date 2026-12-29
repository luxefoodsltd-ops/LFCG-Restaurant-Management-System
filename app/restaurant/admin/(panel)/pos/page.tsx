"use client";

import { useMemo, useState } from "react";
import { Minus, Plus, Search, ShoppingCart } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { PaymentModal, type PaymentResult } from "@/components/pos/payment-modal";
import { ReceiptModal } from "@/components/receipt/receipt-modal";
import { useToast } from "@/components/providers/toast-provider";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import {
  useOrders,
  type LiveOrder,
} from "@/components/providers/orders-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { useAppSetting } from "@/lib/hooks/use-app-setting";
import { formatCurrency } from "@/lib/format";
import type { PaymentMethod } from "@/lib/payments";
import {
  computeServiceCharge,
  serviceChargeLabel,
  SERVICE_CHARGE_DEFAULTS,
  type ServiceChargeSettings,
} from "@/lib/service-charge";
import {
  computeDeliveryBowl,
  deliveryBowlLabel,
  DELIVERY_BOWL_DEFAULTS,
  type DeliveryBowlSettings,
} from "@/lib/delivery-bowl";
import {
  PREPARATION_DEFAULTS,
  formatPreparation,
  normalisePreparation,
  type PreparationSettings,
} from "@/lib/preparation";

type CategoryRow = {
  id: string;
  name: string;
  sort_order: number;
};

type MenuRow = {
  id: string;
  name: string;
  category_id: string | null;
  price: number | string;
  is_available: boolean;
  delivery_bowl: boolean;
};

type MenuOptionRow = {
  id: string;
  menu_item_id: string;
  name: string;
  price: number | string;
  sort_order: number;
};

type MenuOption = {
  id: string;
  name: string;
  price: number;
};

type MenuItem = {
  id: string;
  name: string;
  category: string;
  price: number;
  available: boolean;
  /** When true, this item adds the delivery bowl charge on takeaway orders. */
  deliveryBowl?: boolean;
  options: MenuOption[];
};

type CartLine = {
  key: string;
  itemId: string;
  optionId: string | null;
  name: string;
  category: string;
  deliveryBowl?: boolean;
  unitPrice: number;
  qty: number;
};

const DEFAULT_MENU: MenuItem[] = [
  { id: "m1", name: "Jollof Rice & Chicken", category: "Rice", price: 125, available: true, options: [] },
  { id: "m2", name: "Fried Rice & Turkey", category: "Rice", price: 175, available: true, options: [] },
  { id: "m3", name: "Grilled Barracuda", category: "Grills", price: 250, available: true, options: [] },
  { id: "m4", name: "Cassava Leaves with Beef", category: "Grills", price: 145, available: true, options: [] },
  { id: "m5", name: "Pepper Soup (Fish)", category: "Soups", price: 90, available: true, options: [] },
  { id: "m6", name: "Egusi Soup with Foofoo", category: "Soups", price: 130, available: true, options: [] },
  { id: "m7", name: "Roasted Plantain", category: "Sides", price: 35, available: true, options: [] },
  { id: "m8", name: "French Fries", category: "Sides", price: 45, available: true, options: [] },
  { id: "m9", name: "Bottled Water", category: "Drinks", price: 10, available: true, options: [] },
  { id: "m10", name: "Fresh Juice", category: "Drinks", price: 25, available: true, options: [] },
];

const CHANNELS = [
  { value: "dine-in", label: "Dine-in" },
  { value: "takeaway", label: "Takeaway" },
  { value: "delivery", label: "Delivery" },
];

function lineKey(itemId: string, optionId: string | null) {
  return optionId ? `${itemId}::${optionId}` : itemId;
}

export default function PosPage() {
  const { toast } = useToast();
  const { restaurant, user } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const { createOrder, saveSplitBill } = useOrders();
  const restaurantId = restaurant?.id ?? null;

  const { value: serviceSettings } = useAppSetting<ServiceChargeSettings>(
    "charge-service",
    restaurantId,
    SERVICE_CHARGE_DEFAULTS,
  );

  const { value: bowlSettings } = useAppSetting<DeliveryBowlSettings>(
    "charge-bowl",
    restaurantId,
    DELIVERY_BOWL_DEFAULTS,
  );

  const { value: preparationSettings } = useAppSetting<PreparationSettings>(
    "preparation",
    restaurantId,
    PREPARATION_DEFAULTS,
  );

  const { rows: categoryRows } = useSupabaseTable<CategoryRow>("categories", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "sort_order" },
  });
  const { rows: menuRows, loading: menuLoading } = useSupabaseTable<MenuRow>(
    "menu_items",
    { restaurantId, businessId: activeBusinessId, orderBy: { column: "name" } },
  );
  const { rows: optionRows } = useSupabaseTable<MenuOptionRow>(
    "menu_item_options",
    { restaurantId, businessId: activeBusinessId, orderBy: { column: "sort_order" } },
  );

  const [activeCategory, setActiveCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Record<string, CartLine>>({});
  const [channel, setChannel] = useState("dine-in");
  const [tableLabel, setTableLabel] = useState("");
  const [preparation, setPreparation] = useState<string[]>([]);
  const [prepOpen, setPrepOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [outOfStock, setOutOfStock] = useState<MenuItem | null>(null);
  const [choosing, setChoosing] = useState<MenuItem | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<LiveOrder | null>(null);

  const menu = useMemo<MenuItem[]>(() => {
    if (menuRows.length === 0) return DEFAULT_MENU;
    const categoryNames = new Map(categoryRows.map((row) => [row.id, row.name]));
    const optionsByItem = new Map<string, MenuOptionRow[]>();
    for (const option of optionRows) {
      const list = optionsByItem.get(option.menu_item_id) ?? [];
      list.push(option);
      optionsByItem.set(option.menu_item_id, list);
    }
    return menuRows.map((item) => ({
      id: item.id,
      name: item.name,
      category:
        (item.category_id ? categoryNames.get(item.category_id) : null) ??
        "Uncategorised",
      price: typeof item.price === "string" ? Number(item.price) : item.price,
      available: item.is_available !== false,
      deliveryBowl: Boolean(item.delivery_bowl),
      options: (optionsByItem.get(item.id) ?? [])
        .slice()
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((option) => ({
          id: option.id,
          name: option.name,
          price:
            typeof option.price === "string" ? Number(option.price) : option.price,
        })),
    }));
  }, [menuRows, optionRows, categoryRows]);

  const categories = useMemo(() => {
    const names = Array.from(new Set(menu.map((item) => item.category)));
    return ["All", ...names];
  }, [menu]);

  const visibleItems = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return menu.filter((item) => {
      if (activeCategory !== "All" && item.category !== activeCategory) {
        return false;
      }
      if (needle && !item.name.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [menu, activeCategory, query]);

  const lineItems = useMemo(() => Object.values(cart), [cart]);

  const preparationOptions = normalisePreparation(preparationSettings?.options);
  const preparationEnabled = preparationSettings?.enabled ?? true;

  function togglePreparation(option: string) {
    setPreparation((prev) =>
      prev.includes(option)
        ? prev.filter((value) => value !== option)
        : [...prev, option],
    );
  }

  const subtotal = lineItems.reduce(
    (sum, line) => sum + line.qty * line.unitPrice,
    0,
  );
  const serviceCharge = computeServiceCharge(subtotal, serviceSettings, channel);
  const deliveryBowl = computeDeliveryBowl(
    lineItems.map((line) => ({
      unitPrice: line.unitPrice,
      quantity: line.qty,
      deliveryBowl: line.deliveryBowl,
    })),
    bowlSettings,
    channel,
  );
  const total = subtotal + serviceCharge + deliveryBowl;
  const itemCount = lineItems.reduce((sum, line) => sum + line.qty, 0);

  function addLine(item: MenuItem, option: MenuOption | null) {
    const key = lineKey(item.id, option?.id ?? null);
    const name = option ? `${item.name} (${option.name})` : item.name;
    const unitPrice = option ? option.price : item.price;
    setCart((prev) => {
      const existing = prev[key];
      return {
        ...prev,
        [key]: existing
          ? { ...existing, qty: existing.qty + 1 }
          : {
              key,
              itemId: item.id,
              optionId: option?.id ?? null,
              name,
              category: item.category,
              deliveryBowl: item.deliveryBowl,
              unitPrice,
              qty: 1,
            },
      };
    });
  }

  function tryAdd(item: MenuItem) {
    if (!item.available) {
      setOutOfStock(item);
      return;
    }
    if (item.options.length > 0) {
      setChoosing(item);
      return;
    }
    addLine(item, null);
  }

  function incrementLine(key: string) {
    setCart((prev) =>
      prev[key] ? { ...prev, [key]: { ...prev[key], qty: prev[key].qty + 1 } } : prev,
    );
  }

  function decrement(key: string) {
    setCart((prev) => {
      const line = prev[key];
      if (!line) return prev;
      const next = { ...prev };
      if (line.qty <= 1) delete next[key];
      else next[key] = { ...line, qty: line.qty - 1 };
      return next;
    });
  }

  async function handlePayment(result: PaymentResult) {
    if (submitting) return;
    setSubmitting(true);

    const isSplit = result.paymentType === "split";
    const nonSplitStatus =
      !isSplit && result.amountPaid >= total
        ? "paid"
        : !isSplit && result.amountPaid > 0
          ? "partial"
          : "unpaid";

    const order = await createOrder({
      channel,
      tableLabel: tableLabel.trim() || null,
      serviceCharge,
      deliveryBowl,
      preparationNote: formatPreparation(preparation),
      source: "pos",
      createdByName: user?.fullName ?? null,
      paymentType: isSplit ? null : (result.paymentType as PaymentMethod),
      paymentStatus: isSplit ? "split" : nonSplitStatus,
      amountPaid: result.amountPaid,
      changeDue: isSplit ? 0 : result.changeDue,
      items: lineItems.map((line) => ({
        menuItemId: line.itemId,
        name: line.name,
        quantity: line.qty,
        unitPrice: line.unitPrice,
      })),
    });

    if (!order) {
      setSubmitting(false);
      setPaymentOpen(false);
      return;
    }

    if (isSplit && result.split) {
      await saveSplitBill(order.id, result.split.guestCount, result.split.shares, true);
    }

    setSubmitting(false);
    setPaymentOpen(false);
    setCart({});
    setTableLabel("");
    setPreparation([]);
    setPrepOpen(false);

    toast(`Order ${order.code} sent to kitchen · ${formatCurrency(order.total)}`);
    setReceiptOrder(order);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Point of Sale"
        description="Build an order from the live menu and send it straight to the kitchen."
        actions={
          <div className="flex items-center gap-2">
            {menuLoading ? <Badge tone="neutral">Syncing menu…</Badge> : null}
            <Badge tone="primary">Counter 1</Badge>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {categories.map((category) => (
                <Button
                  key={category}
                  variant={activeCategory === category ? "primary" : "outline"}
                  size="sm"
                  onClick={() => setActiveCategory(category)}
                >
                  {category}
                </Button>
              ))}
            </div>
            <div className="relative sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search menu..."
                className="pl-9"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {visibleItems.map((item) => {
              const fromPrice = item.options.length
                ? Math.min(...item.options.map((option) => option.price))
                : item.price;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => tryAdd(item)}
                  aria-disabled={!item.available}
                  className={
                    item.available
                      ? "flex flex-col justify-between gap-3 rounded-2xl border border-border bg-surface p-4 text-left shadow-sm transition-colors hover:border-primary hover:bg-primary-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                      : "flex flex-col justify-between gap-3 rounded-2xl border border-dashed border-border bg-background p-4 text-left opacity-60 transition-colors hover:border-danger"
                  }
                >
                  <div className="space-y-2">
                    <p className="text-sm font-medium text-foreground">
                      {item.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-1">
                      <Badge tone={item.available ? "neutral" : "danger"}>
                        {item.available ? item.category : "Out of stock"}
                      </Badge>
                      {item.options.length ? (
                        <Badge tone="info">
                          {item.options.length} option
                          {item.options.length === 1 ? "" : "s"}
                        </Badge>
                      ) : null}
                    </div>
                  </div>
                  <span className="text-sm font-semibold text-primary">
                    {item.options.length
                      ? `from ${formatCurrency(fromPrice)}`
                      : formatCurrency(item.price)}
                  </span>
                </button>
              );
            })}

            {visibleItems.length === 0 ? (
              <div className="col-span-full rounded-2xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted">
                No menu items match your search.
              </div>
            ) : null}
          </div>
        </div>

        <Card className="h-fit lg:sticky lg:top-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4" />
              Current order
            </CardTitle>
            <Badge tone="neutral">{itemCount} items</Badge>
          </CardHeader>
          <CardBody className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="pos-channel">Channel</Label>
                <Select
                  id="pos-channel"
                  value={channel}
                  onChange={(event) => setChannel(event.target.value)}
                >
                  {CHANNELS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="pos-table">Table / note</Label>
                <Input
                  id="pos-table"
                  value={tableLabel}
                  onChange={(event) => setTableLabel(event.target.value)}
                  placeholder="e.g. Table 4"
                />
              </div>
            </div>

            {preparationEnabled && preparationOptions.length > 0 ? (
              <div className="relative">
                <Label htmlFor="pos-preparation">Method of preparation</Label>
                <button
                  id="pos-preparation"
                  type="button"
                  onClick={() => setPrepOpen((open) => !open)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left text-sm text-foreground transition-colors hover:border-primary"
                >
                  <span className="truncate">
                    {preparation.length > 0
                      ? preparation.join(", ")
                      : "Select (optional)"}
                  </span>
                  <span className="shrink-0 text-xs text-muted">
                    {prepOpen ? "Close" : "Choose"}
                  </span>
                </button>
                {prepOpen ? (
                  <div className="absolute left-0 top-full z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-border bg-surface p-2 shadow-lg">
                    {preparationOptions.map((option) => (
                      <label
                        key={option}
                        className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm text-foreground transition-colors hover:bg-primary-light"
                      >
                        <input
                          type="checkbox"
                          checked={preparation.includes(option)}
                          onChange={() => togglePreparation(option)}
                          className="h-4 w-4 rounded border-border accent-primary"
                        />
                        <span>{option}</span>
                      </label>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {lineItems.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted">
                Cart is empty. Tap an item to add it.
              </p>
            ) : (
              <div className="space-y-3">
                {lineItems.map((line) => (
                  <div
                    key={line.key}
                    className="flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {line.name}
                      </p>
                      <p className="text-xs text-muted">
                        {formatCurrency(line.unitPrice)} each
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => decrement(line.key)}
                        aria-label={`Remove one ${line.name}`}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </Button>
                      <span className="w-6 text-center text-sm text-foreground">
                        {line.qty}
                      </span>
                      <Button
                        variant="outline"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => incrementLine(line.key)}
                        aria-label={`Add one ${line.name}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="border-t border-border pt-4 text-sm">
              <div className="flex justify-between py-1 text-muted">
                <span>Subtotal</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              {serviceCharge > 0 ? (
                <div className="flex justify-between py-1 text-muted">
                  <span>{serviceChargeLabel(serviceSettings)}</span>
                  <span>{formatCurrency(serviceCharge)}</span>
                </div>
              ) : null}
              {deliveryBowl > 0 ? (
                <div className="flex justify-between py-1 text-muted">
                  <span>{deliveryBowlLabel()}</span>
                  <span>{formatCurrency(deliveryBowl)}</span>
                </div>
              ) : null}
              <div className="mt-2 flex justify-between border-t border-border pt-3 text-base font-semibold text-foreground">
                <span>Total</span>
                <span>{formatCurrency(total)}</span>
              </div>
            </div>

            <div className="space-y-2">
              <Button
                className="w-full"
                disabled={lineItems.length === 0 || submitting}
                onClick={() => setPaymentOpen(true)}
              >
                {lineItems.length > 0
                  ? submitting
                    ? "Sending…"
                    : `Charge ${formatCurrency(total)}`
                  : "Charge"}
              </Button>
              <Button
                variant="outline"
                className="w-full"
                disabled={lineItems.length === 0}
                onClick={() => setCart({})}
              >
                Clear order
              </Button>
            </div>
          </CardBody>
        </Card>
      </div>

      <Modal
        open={choosing !== null}
        onClose={() => setChoosing(null)}
        title={choosing ? `Choose an option — ${choosing.name}` : "Choose an option"}
        description="Each option is sold at its own price."
        footer={
          <Button variant="outline" onClick={() => setChoosing(null)}>
            Cancel
          </Button>
        }
      >
        <div className="grid gap-2">
          {choosing?.options.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => {
                addLine(choosing, option);
                setChoosing(null);
              }}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 text-left text-sm transition-colors hover:border-primary hover:bg-primary-light"
            >
              <span className="font-medium text-foreground">{option.name}</span>
              <span className="font-semibold text-primary">
                {formatCurrency(option.price)}
              </span>
            </button>
          ))}
        </div>
      </Modal>

      <AlertDialog
        open={outOfStock !== null}
        onClose={() => setOutOfStock(null)}
        title="Item out of stock"
        message={
          outOfStock
            ? `${outOfStock.name} is currently out of stock and cannot be ordered. Please choose another item or update its availability in the Food Availability settings.`
            : ""
        }
      />

      <PaymentModal
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        onConfirm={handlePayment}
        total={total}
        title="Take payment"
        description="Record the amount paid, payment method and optional split before sending the order."
        confirmLabel="Confirm & send to kitchen"
      />

      <ReceiptModal
        order={receiptOrder}
        open={receiptOrder !== null}
        onClose={() => setReceiptOrder(null)}
      />
    </div>
  );
}
