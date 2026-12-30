"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  CheckCircle2,
  Download,
  Heart,
  Loader2,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  computeServiceCharge,
  serviceChargeLabel,
  type ServiceChargeSettings,
} from "@/lib/service-charge";
import {
  PREPARATION_DEFAULTS,
  formatPreparation,
  normalisePreparation,
  type PreparationSettings,
} from "@/lib/preparation";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { Modal } from "@/components/ui/modal";
import { formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";

type Restaurant = {
  id: string;
  name: string;
  slug: string;
  currency: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
};

type BusinessInfo = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  logo_url: string | null;
  cover_url: string | null;
  opening_hours: string | null;
};

type Category = { id: string; name: string; sort_order: number };

type MenuItem = {
  id: string;
  name: string;
  description: string | null;
  category_id: string | null;
  price: number | string;
  image_url: string | null;
  is_available: boolean;
  requires_side: boolean;
};

type MenuOptionRow = {
  id: string;
  menu_item_id: string;
  name: string;
  price: number | string;
  is_available: boolean;
};

type MenuItemOption = { id: string; name: string; price: number };

type MenuItemView = MenuItem & {
  category: string;
  priceValue: number;
  options: MenuItemOption[];
  /** Lowest sellable price (cheapest option, or the baseline price). */
  fromPrice: number;
  hasOptions: boolean;
};

type CartLine = {
  key: string;
  item: MenuItemView;
  optionId: string | null;
  optionName: string | null;
  unitPrice: number;
  qty: number;
};

function readTableToken() {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get("t") ?? "";
}

function imageFor(item: { image_url: string | null; name: string }) {
  if (item.image_url) return item.image_url;
  const prompt = encodeURIComponent(
    `professional food photography of ${item.name}, plated restaurant dish, warm soft lighting, appetizing, top-down`,
  );
  return `https://coresg-normal.trae.ai/api/ide/v1/text_to_image?prompt=${prompt}&image_size=square_hd`;
}

function money(value: number, currency: string) {
  return formatCurrency(value, currency);
}

// Categories featured first on the customer ordering page, in this order.
const FEATURED_CATEGORIES = ["platter", "main"];

/** Display rank for a category: lower shows earlier (featured categories first). */
function categoryRank(name: string) {
  const lower = name.toLowerCase();
  const index = FEATURED_CATEGORIES.findIndex((keyword) => lower.includes(keyword));
  return index === -1 ? FEATURED_CATEGORIES.length : index;
}

export default function PublicOrderPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? "";

  const supabase = useMemo(() => createClient(), []);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [business, setBusiness] = useState<BusinessInfo | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [options, setOptions] = useState<MenuOptionRow[]>([]);
  const [tableName, setTableName] = useState<string | null>(null);

  const [cart, setCart] = useState<Record<string, CartLine>>({});
  const [favourites, setFavourites] = useState<Record<string, boolean>>({});
  const [activeCategory, setActiveCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [priceCap, setPriceCap] = useState<number>(0);
  const [outOfStock, setOutOfStock] = useState<MenuItem | null>(null);
  const [choosing, setChoosing] = useState<MenuItemView | null>(null);
  const [basketOpen, setBasketOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [allowSideChoice, setAllowSideChoice] = useState(false);
  const [serviceSettings, setServiceSettings] =
    useState<ServiceChargeSettings | null>(null);
  const [preparationSettings, setPreparationSettings] =
    useState<PreparationSettings | null>(null);
  const [preparation, setPreparation] = useState<string[]>([]);
  const [prepOpen, setPrepOpen] = useState(false);
  const [sides, setSides] = useState<Record<string, string>>({});
  const [sideAlert, setSideAlert] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{
    code: string;
    total: number;
    table: string | null;
  } | null>(null);

  const currency = restaurant?.currency ?? "SLE";

  const load = useCallback(async () => {
    setLoading(true);
    const tableToken = readTableToken();

    // Resolve the account from either the account slug or a business slug, so
    // each business unit can share its own ordering link (/order/<slug>).
    let restaurantRow = (
      await supabase
        .from("restaurants")
        .select("id, name, slug, currency, address, city, phone")
        .eq("slug", slug)
        .eq("is_active", true)
        .maybeSingle()
    ).data as unknown as Restaurant | null;

    let slugBusiness: BusinessInfo | null = null;
    if (!restaurantRow) {
      const { data: bizBySlug } = await supabase
        .from("businesses")
        .select("id, restaurant_id, name, address, phone, logo_url, cover_url, opening_hours, is_active")
        .eq("slug", slug)
        .eq("is_active", true)
        .maybeSingle();
      const biz = bizBySlug as (BusinessInfo & { restaurant_id: string }) | null;
      if (biz) {
        const { data: account } = await supabase
          .from("restaurants")
          .select("id, name, slug, currency, address, city, phone")
          .eq("id", biz.restaurant_id)
          .eq("is_active", true)
          .maybeSingle();
        restaurantRow = account as unknown as Restaurant | null;
        if (account) slugBusiness = biz;
      }
    }

    if (!restaurantRow) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    const rid = restaurantRow.id;
    setRestaurant(restaurantRow);

    // Resolve which business unit this guest is ordering from. A business slug
    // wins outright; otherwise a table's business; otherwise the default unit.
    let businessId: string | null = slugBusiness?.id ?? null;
    if (tableToken) {
      const { data: tableRow } = await supabase
        .from("restaurant_tables")
        .select("name, business_id")
        .eq("qr_token", tableToken)
        .eq("restaurant_id", rid)
        .maybeSingle();
      const table = tableRow as { name: string; business_id: string | null } | null;
      if (table) {
        setTableName(table.name);
        if (table.business_id) businessId = table.business_id;
      }
    }

    let businessInfo: BusinessInfo | null = slugBusiness;
    if (businessId && !businessInfo) {
      const { data } = await supabase
        .from("businesses")
        .select("id, name, address, phone, logo_url, cover_url, opening_hours")
        .eq("id", businessId)
        .maybeSingle();
      businessInfo = (data as BusinessInfo | null) ?? null;
    }
    if (!businessId) {
      const { data: bizRow } = await supabase
        .from("businesses")
        .select("id, name, address, phone, logo_url, cover_url, opening_hours")
        .eq("restaurant_id", rid)
        .eq("is_active", true)
        .order("sort_order")
        .order("created_at")
        .limit(1)
        .maybeSingle();
      const first = (bizRow as BusinessInfo | null) ?? null;
      if (first) {
        businessId = first.id;
        businessInfo = first;
      }
    }
    setBusiness(businessInfo);

    let categoryQuery = supabase
      .from("categories")
      .select("id, name, sort_order")
      .eq("restaurant_id", rid);
    let menuQuery = supabase
      .from("menu_items")
      .select("id, name, description, category_id, price, image_url, is_available, requires_side")
      .eq("restaurant_id", rid);
    let optionsQuery = supabase
      .from("menu_item_options")
      .select("id, menu_item_id, name, price, is_available")
      .eq("restaurant_id", rid);
    if (businessId) {
      categoryQuery = categoryQuery.eq("business_id", businessId);
      menuQuery = menuQuery.eq("business_id", businessId);
      optionsQuery = optionsQuery.eq("business_id", businessId);
    }

    const [{ data: categoryRows }, { data: menuRows }, { data: optionRows }] =
      await Promise.all([
        categoryQuery.order("sort_order"),
        menuQuery.order("name"),
        optionsQuery.order("name"),
      ]);

    setCategories((categoryRows ?? []) as unknown as Category[]);
    setMenu((menuRows ?? []) as unknown as MenuItem[]);
    setOptions((optionRows ?? []) as unknown as MenuOptionRow[]);

    let servingQuery = supabase
      .from("app_settings")
      .select("value")
      .eq("restaurant_id", rid)
      .eq("key", "serving");
    servingQuery = businessId
      ? servingQuery.eq("business_id", businessId)
      : servingQuery.is("business_id", null);
    const { data: servingRow } = await servingQuery.maybeSingle();
    setAllowSideChoice(
      Boolean(
        (servingRow as { value?: { allowSideChoice?: boolean } } | null)?.value
          ?.allowSideChoice,
      ),
    );

    let chargeQuery = supabase
      .from("app_settings")
      .select("value")
      .eq("restaurant_id", rid)
      .eq("key", "charge-service");
    chargeQuery = businessId
      ? chargeQuery.eq("business_id", businessId)
      : chargeQuery.is("business_id", null);
    const { data: chargeRow } = await chargeQuery.maybeSingle();
    setServiceSettings(
      (chargeRow as { value?: ServiceChargeSettings } | null)?.value ?? null,
    );

    // "Method of preparation" options — business-specific row, then account level.
    let prepQuery = supabase
      .from("app_settings")
      .select("value")
      .eq("restaurant_id", rid)
      .eq("key", "preparation");
    prepQuery = businessId
      ? prepQuery.eq("business_id", businessId)
      : prepQuery.is("business_id", null);
    let prepRow = (await prepQuery.maybeSingle()).data;
    if (!prepRow && businessId) {
      const { data: accountPrep } = await supabase
        .from("app_settings")
        .select("value")
        .eq("restaurant_id", rid)
        .eq("key", "preparation")
        .is("business_id", null)
        .maybeSingle();
      prepRow = accountPrep;
    }
    const prepValue = (prepRow as { value?: PreparationSettings } | null)?.value;
    setPreparationSettings(
      prepValue
        ? {
            enabled: prepValue.enabled ?? true,
            options: normalisePreparation(prepValue.options),
          }
        : null,
    );

    setLoading(false);
  }, [supabase, slug]);

  useEffect(() => {
    void load();
  }, [load]);

  const menuWithCategory = useMemo<MenuItemView[]>(() => {
    const categoryNames = new Map(categories.map((row) => [row.id, row.name]));
    const optionsByItem = new Map<string, MenuItemOption[]>();
    for (const option of options) {
      if (option.is_available === false) continue;
      const list = optionsByItem.get(option.menu_item_id) ?? [];
      list.push({
        id: option.id,
        name: option.name,
        price:
          typeof option.price === "string" ? Number(option.price) : option.price,
      });
      optionsByItem.set(option.menu_item_id, list);
    }
    return menu
      .map((item) => {
        const itemOptions = optionsByItem.get(item.id) ?? [];
        const priceValue =
          typeof item.price === "string" ? Number(item.price) : item.price;
        return {
          ...item,
          category:
            (item.category_id ? categoryNames.get(item.category_id) : null) ?? "Menu",
          priceValue,
          options: itemOptions,
          hasOptions: itemOptions.length > 0,
          fromPrice: itemOptions.length
            ? Math.min(...itemOptions.map((option) => option.price))
            : priceValue,
        };
      })
      // Feature the "platter" and "mains" categories up front; keep the rest and
      // the ordering within each group alphabetical by name.
      .sort((a, b) => {
        const rank = categoryRank(a.category) - categoryRank(b.category);
        return rank !== 0 ? rank : a.name.localeCompare(b.name);
      });
  }, [menu, options, categories]);

  const priceBounds = useMemo(() => {
    if (menuWithCategory.length === 0) return { min: 0, max: 0 };
    const prices = menuWithCategory.map((item) => item.fromPrice);
    return { min: Math.floor(Math.min(...prices)), max: Math.ceil(Math.max(...prices)) };
  }, [menuWithCategory]);

  useEffect(() => {
    if (priceBounds.max > 0) setPriceCap(priceBounds.max);
  }, [priceBounds.max]);

  const categoryTabs = useMemo(() => {
    const names = Array.from(new Set(menuWithCategory.map((item) => item.category)));
    return ["All", ...names];
  }, [menuWithCategory]);

  const visibleItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    return menuWithCategory.filter((item) => {
      if (activeCategory !== "All" && item.category !== activeCategory) return false;
      if (term && !`${item.name} ${item.description ?? ""}`.toLowerCase().includes(term))
        return false;
      if (priceBounds.max > 0 && item.fromPrice > priceCap) return false;
      return true;
    });
  }, [menuWithCategory, activeCategory, search, priceCap, priceBounds.max]);

  const cartLines: CartLine[] = useMemo(() => Object.values(cart), [cart]);

  const itemCount = cartLines.reduce((sum, line) => sum + line.qty, 0);
  const subtotal = cartLines.reduce(
    (sum, line) => sum + line.qty * line.unitPrice,
    0,
  );
  const serviceCharge = computeServiceCharge(subtotal, serviceSettings, "dine-in");
  const total = subtotal + serviceCharge;

  const sideOptions = useMemo(
    () => menuWithCategory.filter((item) => item.category.toLowerCase().includes("side")),
    [menuWithCategory],
  );

  const preparationOptions =
    preparationSettings?.options ?? PREPARATION_DEFAULTS.options;
  const preparationEnabled =
    preparationSettings?.enabled ?? PREPARATION_DEFAULTS.enabled;

  function togglePreparation(option: string) {
    setPreparation((prev) =>
      prev.includes(option)
        ? prev.filter((value) => value !== option)
        : [...prev, option],
    );
  }

  function needsSide(item: MenuItemView) {
    return allowSideChoice && item.requires_side && sideOptions.length > 0;
  }

  function sideNote(line: CartLine) {
    const chosenId = sides[line.key];
    if (!chosenId) return null;
    const chosen = sideOptions.find((option) => option.id === chosenId);
    return chosen ? `Side: ${chosen.name}` : null;
  }

  function lineKeyFor(itemId: string, optionId: string | null) {
    return optionId ? `${itemId}::${optionId}` : itemId;
  }

  function itemQty(itemId: string) {
    return Object.values(cart).reduce(
      (sum, line) => sum + (line.item.id === itemId ? line.qty : 0),
      0,
    );
  }

  function addLine(item: MenuItemView, option: MenuItemOption | null) {
    const key = lineKeyFor(item.id, option?.id ?? null);
    setCart((prev) => {
      const existing = prev[key];
      return {
        ...prev,
        [key]: existing
          ? { ...existing, qty: existing.qty + 1 }
          : {
              key,
              item,
              optionId: option?.id ?? null,
              optionName: option?.name ?? null,
              unitPrice: option ? option.price : item.priceValue,
              qty: 1,
            },
      };
    });
  }

  function addItem(item: MenuItemView) {
    if (!item.is_available) {
      setOutOfStock(item);
      return;
    }
    if (item.hasOptions) {
      setChoosing(item);
      return;
    }
    addLine(item, null);
    if (needsSide(item) && !sides[item.id]) {
      setSideAlert("Choose one side for serving in the basket.");
    }
  }

  function chooseOption(item: MenuItemView, option: MenuItemOption) {
    addLine(item, option);
    setChoosing(null);
    if (needsSide(item) && !sides[lineKeyFor(item.id, option.id)]) {
      setSideAlert("Choose one side for serving in the basket.");
    }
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

  function removeLine(key: string) {
    setCart((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  async function placeOrder() {
    if (submitting || cartLines.length === 0) return;

    const missingSides = cartLines.filter(
      (line) => needsSide(line.item) && !sides[line.key],
    );
    if (missingSides.length > 0) {
      setSideAlert("Choose one side for serving in the basket.");
      return;
    }

    setSubmitting(true);
    setError(null);

    const { data, error: rpcError } = await supabase.rpc("place_qr_order", {
      p_slug: slug,
      p_table_token: readTableToken() || null,
      p_items: cartLines.map((line) => ({
        menu_item_id: line.item.id,
        name: line.item.name,
        quantity: line.qty,
        price: line.unitPrice,
        option_id: line.optionId,
        note: sideNote(line),
      })),
      p_preparation: formatPreparation(preparation),
    });

    setSubmitting(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    const result = data as { code: string; total: number; table: string | null };
    setConfirmation({
      code: result.code,
      total: Number(result.total),
      table: result.table ?? tableName,
    });
    setCart({});
    setSides({});
    setPreparation([]);
    setPrepOpen(false);
    setBasketOpen(false);
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fdf8ef]">
        <Loader2 className="h-6 w-6 animate-spin text-amber-600" />
      </div>
    );
  }

  if (notFound || !restaurant) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 bg-[#fdf8ef] px-6 text-center">
        <p className="text-lg font-semibold text-stone-900">Restaurant not found</p>
        <p className="text-sm text-stone-500">
          This ordering link is no longer available. Please ask a member of staff
          for help.
        </p>
      </div>
    );
  }

  if (confirmation) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#fdf8ef] px-6 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
          <CheckCircle2 className="h-8 w-8 text-amber-600" />
        </div>
        <div className="space-y-1">
          <p className="text-lg font-semibold text-stone-900">Order received</p>
          <p className="max-w-sm text-sm text-stone-500">
            Your order has been sent to the kitchen. A member of staff will bring
            your receipt and take payment.
          </p>
        </div>
        <div className="w-full max-w-xs space-y-2 rounded-2xl border border-amber-100 bg-white p-4 text-sm shadow-sm">
          <div className="flex justify-between">
            <span className="text-stone-500">Order</span>
            <span className="font-semibold text-stone-900">{confirmation.code}</span>
          </div>
          {confirmation.table ? (
            <div className="flex justify-between">
              <span className="text-stone-500">Table</span>
              <span className="text-stone-700">{confirmation.table}</span>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-amber-100 pt-2 text-base font-semibold text-stone-900">
            <span>Total</span>
            <span>{money(confirmation.total, currency)}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setConfirmation(null);
            setActiveCategory("All");
          }}
          className="rounded-full bg-amber-500 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-amber-600"
        >
          Order more
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fdf8ef] pb-28 text-stone-800">
      <header className="sticky top-0 z-20 border-b border-amber-100 bg-[#fdf8ef]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {business?.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={business.logo_url}
                alt=""
                className="h-10 w-10 shrink-0 rounded-xl border border-amber-100 object-cover"
              />
            ) : null}
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-stone-900">
                {business?.name ?? restaurant.name}
              </p>
              <p className="truncate text-xs text-stone-500">
                {tableName
                  ? `Dining at ${tableName}`
                  : business?.opening_hours
                    ? business.opening_hours
                    : "Guest ordering"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {tableName ? (
              <span className="hidden rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-700 sm:inline">
                {tableName}
              </span>
            ) : null}
            <Link
              href={`/order/${slug}/menu`}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-white px-3 py-2 text-xs font-semibold text-amber-700 shadow-sm transition-colors hover:bg-amber-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download our Menu
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        {business?.cover_url ? (
          <div className="mb-6 overflow-hidden rounded-3xl border border-amber-100 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={business.cover_url}
              alt={`${business.name} cover`}
              className="h-40 w-full object-cover sm:h-56"
            />
          </div>
        ) : null}
        <div className="mb-6 space-y-1">
          <h1 className="text-2xl font-bold text-stone-900">Our Menu</h1>
          <p className="text-sm text-stone-500">
            Browse, add your favourites to the basket and place your order.
          </p>
        </div>

        <div className="mb-5 rounded-3xl border border-amber-200 bg-amber-50 px-4 py-3">
          <p className="text-sm font-bold text-amber-800">
            Quick Notice: This is not a fast food joint, so please wait a few
            minutes while your food is being prepared.
          </p>
        </div>

        <div className="mb-5 space-y-4 rounded-3xl border border-amber-100 bg-white p-4 shadow-sm">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search dishes…"
              className="w-full rounded-full border border-stone-200 bg-[#fdf8ef] py-2.5 pl-9 pr-4 text-sm text-stone-800 outline-none transition-colors placeholder:text-stone-400 focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
            />
          </div>

          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {categoryTabs.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setActiveCategory(category)}
                className={cn(
                  "shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                  activeCategory === category
                    ? "border-amber-500 bg-amber-500 text-white shadow-sm"
                    : "border-stone-200 bg-white text-stone-600 hover:border-amber-300 hover:text-amber-700",
                )}
              >
                {category}
              </button>
            ))}
          </div>

          {priceBounds.max > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-stone-500">
                <span>Max price</span>
                <span className="text-amber-700">{money(priceCap, currency)}</span>
              </div>
              <input
                type="range"
                min={priceBounds.min}
                max={priceBounds.max}
                value={priceCap}
                onChange={(event) => setPriceCap(Number(event.target.value))}
                className="w-full accent-amber-500"
              />
            </div>
          ) : null}
        </div>

        {visibleItems.length === 0 ? (
          <p className="rounded-3xl border border-dashed border-amber-200 bg-white/60 px-4 py-16 text-center text-sm text-stone-500">
            No dishes match your search right now.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleItems.map((item) => {
              const qty = itemQty(item.id);
              const liked = favourites[item.id] ?? false;
              return (
                <article
                  key={item.id}
                  className={cn(
                    "group flex flex-col overflow-hidden rounded-3xl border border-amber-100 bg-white shadow-sm transition-shadow hover:shadow-md",
                    !item.is_available && "opacity-70",
                  )}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-amber-50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imageFor(item)}
                      alt={item.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-amber-700 shadow-sm">
                      {item.category}
                    </span>
                    {!item.is_available ? (
                      <span className="absolute right-3 top-3 rounded-full bg-stone-900/80 px-2.5 py-1 text-[11px] font-semibold text-white">
                        Sold out
                      </span>
                    ) : (
                      <button
                        type="button"
                        aria-label={liked ? "Remove from favourites" : "Add to favourites"}
                        onClick={() =>
                          setFavourites((prev) => ({ ...prev, [item.id]: !liked }))
                        }
                        className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 shadow-sm transition-colors hover:bg-white"
                      >
                        <Heart
                          className={cn(
                            "h-4 w-4",
                            liked ? "fill-rose-500 text-rose-500" : "text-stone-500",
                          )}
                        />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-semibold text-stone-900">
                        {item.name}
                      </h3>
                      {item.description ? (
                        <p className="mt-1 line-clamp-2 text-xs text-stone-500">
                          {item.description}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-amber-700">
                        {item.hasOptions
                          ? `from ${money(item.fromPrice, currency)}`
                          : money(item.priceValue, currency)}
                      </span>

                      {!item.is_available ? (
                        <span className="rounded-full border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-medium text-stone-400">
                          Unavailable
                        </span>
                      ) : item.hasOptions ? (
                        <button
                          type="button"
                          onClick={() => addItem(item)}
                          className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-amber-600"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {qty > 0 ? `Add · ${qty}` : "Options"}
                        </button>
                      ) : qty === 0 ? (
                        <button
                          type="button"
                          onClick={() => addItem(item)}
                          className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-amber-600"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Add
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => decrement(item.id)}
                            aria-label={`Remove one ${item.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-full border border-amber-200 bg-white text-amber-700 transition-colors hover:bg-amber-50"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-5 text-center text-sm font-semibold text-stone-900">
                            {qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => addItem(item)}
                            aria-label={`Add one ${item.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-500 text-white transition-colors hover:bg-amber-600"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {itemCount > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-amber-100 bg-white/95 px-4 py-3 backdrop-blur">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-sm font-medium text-stone-700">
              <ShoppingBag className="h-4 w-4 text-amber-600" />
              {itemCount} item{itemCount === 1 ? "" : "s"} ·{" "}
              <span className="font-semibold text-stone-900">
                {money(total, currency)}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setBasketOpen(true)}
              className="rounded-full bg-amber-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-amber-600"
            >
              View basket
            </button>
          </div>
        </div>
      ) : null}

      {/* Basket slide-out */}
      <div
        className={cn(
          "fixed inset-0 z-40 transition-opacity",
          basketOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
        )}
      >
        <div
          className="absolute inset-0 bg-stone-900/40"
          onClick={() => setBasketOpen(false)}
          aria-hidden
        />
        <aside
          className={cn(
            "absolute right-0 top-0 flex h-full w-full max-w-md flex-col bg-[#fdf8ef] shadow-2xl transition-transform duration-300",
            basketOpen ? "translate-x-0" : "translate-x-full",
          )}
        >
          <div className="flex items-center justify-between border-b border-amber-100 bg-white px-5 py-4">
            <div>
              <p className="text-base font-semibold text-stone-900">Your basket</p>
              <p className="text-xs text-stone-500">
                {itemCount} item{itemCount === 1 ? "" : "s"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setBasketOpen(false)}
              aria-label="Close basket"
              className="flex h-9 w-9 items-center justify-center rounded-full text-stone-500 transition-colors hover:bg-amber-50"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {cartLines.length === 0 ? (
              <p className="py-16 text-center text-sm text-stone-500">
                Your basket is empty.
              </p>
            ) : (
              cartLines.map((line) => (
                <div
                  key={line.key}
                  className="flex gap-3 rounded-2xl border border-amber-100 bg-white p-3"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={imageFor(line.item)}
                    alt={line.item.name}
                    className="h-16 w-16 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-stone-900">
                        {line.item.name}
                        {line.optionName ? (
                          <span className="text-amber-700"> · {line.optionName}</span>
                        ) : null}
                      </p>
                      <button
                        type="button"
                        onClick={() => removeLine(line.key)}
                        aria-label={`Remove ${line.item.name}`}
                        className="text-stone-400 transition-colors hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="text-xs text-stone-500">
                      {money(line.unitPrice, currency)} each
                    </p>
                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => decrement(line.key)}
                          aria-label={`Remove one ${line.item.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded-full border border-amber-200 bg-white text-amber-700 transition-colors hover:bg-amber-50"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-5 text-center text-sm font-semibold text-stone-900">
                          {line.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => incrementLine(line.key)}
                          aria-label={`Add one ${line.item.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-500 text-white transition-colors hover:bg-amber-600"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-semibold text-stone-900">
                        {money(line.unitPrice * line.qty, currency)}
                      </span>
                    </div>

                    {needsSide(line.item) ? (
                      <div className="mt-3 space-y-2">
                        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
                          Choose one side for every platter serving. Your selected
                          side is included with the platter.
                        </p>
                        <label className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-stone-700">
                            Select a side
                          </span>
                          <select
                            value={sides[line.key] ?? ""}
                            onChange={(event) =>
                              setSides((prev) => ({
                                ...prev,
                                [line.key]: event.target.value,
                              }))
                            }
                            className="rounded-full border border-stone-200 bg-white px-3 py-1.5 text-xs text-stone-800 outline-none transition-colors focus:border-amber-400"
                          >
                            <option value="">Choose one side</option>
                            {sideOptions.map((side) => (
                              <option key={side.id} value={side.id}>
                                {side.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-3 border-t border-amber-100 bg-white px-5 py-4">
            {preparationEnabled && preparationOptions.length > 0 ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setPrepOpen((open) => !open)}
                  className="flex w-full items-center justify-between gap-2 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-left text-sm font-medium text-stone-700 transition-colors hover:border-amber-300"
                >
                  <span>Method of preparation</span>
                  <span className="text-xs font-semibold text-amber-700">
                    {preparation.length > 0
                      ? `${preparation.length} selected`
                      : "Select (optional)"}
                  </span>
                </button>
                {preparation.length > 0 ? (
                  <p className="mt-2 text-xs text-stone-500">
                    {preparation.join(", ")}
                  </p>
                ) : null}
                {prepOpen ? (
                  <div className="absolute bottom-full left-0 z-10 mb-2 max-h-56 w-full overflow-y-auto rounded-2xl border border-amber-100 bg-white p-2 shadow-lg">
                    {preparationOptions.map((option) => (
                      <label
                        key={option}
                        className="flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm text-stone-700 transition-colors hover:bg-amber-50"
                      >
                        <input
                          type="checkbox"
                          checked={preparation.includes(option)}
                          onChange={() => togglePreparation(option)}
                          className="h-4 w-4 rounded border-stone-300 accent-amber-500"
                        />
                        <span>{option}</span>
                      </label>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
            <div className="space-y-1 text-sm">
              <div className="flex justify-between text-stone-500">
                <span>Subtotal</span>
                <span>{money(subtotal, currency)}</span>
              </div>
              {serviceCharge > 0 ? (
                <div className="flex justify-between text-stone-500">
                  <span>{serviceChargeLabel(serviceSettings)}</span>
                  <span>{money(serviceCharge, currency)}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-amber-100 pt-2 text-base font-bold text-stone-900">
                <span>Total</span>
                <span>{money(total, currency)}</span>
              </div>
            </div>

            {error ? (
              <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </p>
            ) : null}

            <button
              type="button"
              onClick={() => void placeOrder()}
              disabled={submitting || cartLines.length === 0}
              className="w-full rounded-full bg-amber-500 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Placing order…" : "Place order"}
            </button>
          </div>
        </aside>
      </div>

      <Modal
        open={choosing !== null}
        onClose={() => setChoosing(null)}
        title={choosing ? `Choose an option — ${choosing.name}` : "Choose an option"}
        description="Each option is sold at its own price."
        footer={
          <button
            type="button"
            onClick={() => setChoosing(null)}
            className="rounded-full border border-stone-200 bg-white px-4 py-2 text-sm font-semibold text-stone-700 transition-colors hover:bg-stone-50"
          >
            Cancel
          </button>
        }
      >
        <div className="grid gap-2">
          {choosing?.options.map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => chooseOption(choosing, option)}
              className="flex items-center justify-between gap-3 rounded-xl border border-amber-100 bg-white px-4 py-3 text-left text-sm transition-colors hover:border-amber-300 hover:bg-amber-50"
            >
              <span className="font-medium text-stone-900">{option.name}</span>
              <span className="font-semibold text-amber-700">
                {money(option.price, currency)}
              </span>
            </button>
          ))}
        </div>
      </Modal>

      <AlertDialog
        open={outOfStock !== null}
        onClose={() => setOutOfStock(null)}
        title="Item unavailable"
        message={
          outOfStock
            ? `Sorry, ${outOfStock.name} is out of stock right now and can't be ordered. Please choose something else.`
            : ""
        }
      />

      <AlertDialog
        open={sideAlert !== null}
        onClose={() => setSideAlert(null)}
        title="Choose a side"
        message={sideAlert ?? ""}
      />
    </div>
  );
}
