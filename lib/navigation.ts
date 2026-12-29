import {
  LayoutDashboard,
  UtensilsCrossed,
  ReceiptText,
  Boxes,
  Percent,
  Users,
  MonitorPlay,
  BarChart3,
  PiggyBank,
  Settings as SettingsIcon,
  type LucideIcon,
} from "lucide-react";

export type NavLink = {
  label: string;
  href: string;
  /** Responsibility required to see / access this link. */
  permission?: string;
  /** When set, a live count badge is shown next to the link. */
  badge?: "orders";
};

export type NavModule = {
  id: string;
  label: string;
  icon: LucideIcon;
  /** When set, the module header is itself a link (single-page module). */
  href?: string;
  links?: NavLink[];
  /** Responsibility required for single-page modules. */
  permission?: string;
};

const base = "/restaurant/admin";

export const QUICK_LINKS: NavLink[] = [
  { label: "New order", href: `${base}/pos`, permission: "pos.use" },
  { label: "Point of sale", href: `${base}/pos`, permission: "pos.use" },
  { label: "Kitchen display", href: `${base}/kds`, permission: "kds.view" },
  { label: "Split bill", href: `${base}/split-bill`, permission: "pos.use" },
];

export const NAV_MODULES: NavModule[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    href: `${base}/dashboard`,
    permission: "dashboard.view",
  },
  {
    id: "menu",
    label: "Menu Management",
    icon: UtensilsCrossed,
    links: [
      { label: "Food Items", href: `${base}/food-items`, permission: "menu.manage" },
      { label: "Group Items", href: `${base}/group-items`, permission: "menu.manage" },
      { label: "Categories", href: `${base}/categories`, permission: "menu.manage" },
      { label: "Modifiers", href: `${base}/modifiers`, permission: "menu.manage" },
      { label: "Food Availability", href: `${base}/food-availability`, permission: "menu.manage" },
      { label: "Menu Images", href: `${base}/menu-images`, permission: "menu.manage" },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    icon: ReceiptText,
    links: [
      { label: "Orders", href: `${base}/orders`, permission: "orders.manage", badge: "orders" },
      { label: "Receipts", href: `${base}/receipts`, permission: "receipts.view" },
      { label: "Legacy Orders", href: `${base}/legacy-orders`, permission: "orders.manage" },
      { label: "Tables", href: `${base}/tables`, permission: "tables.manage" },
      { label: "QR Codes", href: `${base}/qr-codes`, permission: "qr.manage" },
      { label: "POS", href: `${base}/pos`, permission: "pos.use" },
      { label: "Split Bill", href: `${base}/split-bill`, permission: "pos.use" },
      { label: "KDS", href: `${base}/kds`, permission: "kds.view" },
    ],
  },
  {
    id: "inventory",
    label: "Inventory",
    icon: Boxes,
    links: [
      { label: "Stock Overview", href: `${base}/inventory`, permission: "inventory.manage" },
      { label: "Ingredients", href: `${base}/ingredients`, permission: "inventory.manage" },
      { label: "Units", href: `${base}/units`, permission: "inventory.manage" },
      { label: "Recipes", href: `${base}/recipes`, permission: "inventory.manage" },
      { label: "Purchases", href: `${base}/purchases`, permission: "inventory.manage" },
      { label: "Outgoing", href: `${base}/inventory/outgoing`, permission: "inventory.manage" },
      { label: "Suppliers", href: `${base}/suppliers`, permission: "inventory.manage" },
      { label: "Adjustments", href: `${base}/inventory/adjustments`, permission: "inventory.manage" },
      { label: "Restocks", href: `${base}/inventory/restocks`, permission: "inventory.manage" },
      { label: "Forecast", href: `${base}/inventory/forecast`, permission: "inventory.manage" },
      { label: "Waste — Food", href: `${base}/inventory/waste/food`, permission: "inventory.manage" },
      { label: "Waste — Inventory", href: `${base}/inventory/waste/inventory`, permission: "inventory.manage" },
      { label: "Stock Report", href: `${base}/reports/stock`, permission: "inventory.manage" },
    ],
  },
  {
    id: "charges",
    label: "Charges & Taxes",
    icon: Percent,
    links: [
      { label: "Delivery Charges", href: `${base}/charges/delivery`, permission: "charges.manage" },
      { label: "Cash on Delivery", href: `${base}/charges/cod`, permission: "charges.manage" },
      { label: "Service Charge", href: `${base}/charges/service`, permission: "charges.manage" },
      { label: "Delivery Bowl", href: `${base}/charges/bowl`, permission: "charges.manage" },
      { label: "GST", href: `${base}/charges/gst`, permission: "charges.manage" },
      { label: "Tourism Levy", href: `${base}/charges/tourism`, permission: "charges.manage" },
    ],
  },
  {
    id: "customers",
    label: "Customers",
    icon: Users,
    links: [
      { label: "Customers", href: `${base}/customers`, permission: "customers.manage" },
      { label: "Loyalty", href: `${base}/loyalty`, permission: "customers.manage" },
      { label: "Coupons", href: `${base}/coupons`, permission: "customers.manage" },
      { label: "Staff Meals", href: `${base}/staff-meals`, permission: "customers.manage" },
    ],
  },
  {
    id: "signage",
    label: "Digital Signage",
    icon: MonitorPlay,
    links: [
      { label: "Content", href: `${base}/signage/content`, permission: "signage.manage" },
      { label: "Playlists", href: `${base}/signage/playlists`, permission: "signage.manage" },
      { label: "Schedules", href: `${base}/signage/schedules`, permission: "signage.manage" },
      { label: "Devices", href: `${base}/signage/devices`, permission: "signage.manage" },
      { label: "Player", href: `${base}/signage/player`, permission: "signage.manage" },
      { label: "Multi-view", href: `${base}/signage/multi-view`, permission: "signage.manage" },
    ],
  },
  {
    id: "savings",
    label: "Savings & Payroll",
    icon: PiggyBank,
    links: [
      { label: "Savings Report", href: `${base}/reports/savings`, permission: "reports.view" },
      { label: "Savings Accounts", href: `${base}/settings/savings`, permission: "settings.manage" },
      { label: "Deposits", href: `${base}/deposits`, permission: "savings.manage" },
      { label: "Withdrawals", href: `${base}/withdrawals`, permission: "savings.manage" },
      { label: "Payroll", href: `${base}/payroll`, permission: "savings.manage" },
    ],
  },
  {
    id: "reports",
    label: "Reports & Analytics",
    icon: BarChart3,
    links: [
      { label: "Sales Report", href: `${base}/reports/sales`, permission: "reports.view" },
      { label: "Transactions", href: `${base}/reports/transactions`, permission: "reports.view" },
      { label: "Item Sales", href: `${base}/reports/item-sales`, permission: "reports.view" },
      { label: "Category Sales", href: `${base}/reports/category-sales`, permission: "reports.view" },
      { label: "Daily Report", href: `${base}/reports/daily`, permission: "reports.view" },
      { label: "Savings", href: `${base}/reports/savings`, permission: "reports.view" },
      { label: "Cash Drawer", href: `${base}/reports/cash-drawer`, permission: "reports.view" },
      { label: "Staff Meals", href: `${base}/reports/staff-meals`, permission: "reports.view" },
      { label: "Legacy Sales", href: `${base}/reports/legacy-sales`, permission: "reports.view" },
      { label: "Stock Report", href: `${base}/reports/stock`, permission: "inventory.manage" },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    icon: SettingsIcon,
    links: [
      { label: "General", href: `${base}/settings/general`, permission: "settings.manage" },
      { label: "Restaurant", href: `${base}/settings/restaurant`, permission: "settings.manage" },
      { label: "Businesses", href: `${base}/settings/businesses`, permission: "settings.manage" },
      { label: "Business Hours", href: `${base}/settings/hours`, permission: "settings.manage" },
      { label: "Orders", href: `${base}/settings/orders`, permission: "settings.manage" },
      { label: "Serving", href: `${base}/settings/serving`, permission: "settings.manage" },
      { label: "Preparation", href: `${base}/settings/preparation`, permission: "settings.manage" },
      { label: "Payment Methods", href: `${base}/settings/payment-methods`, permission: "settings.manage" },
      { label: "Inventory", href: `${base}/settings/inventory`, permission: "settings.manage" },
      { label: "Receipt", href: `${base}/settings/receipt`, permission: "settings.manage" },
      { label: "Reports", href: `${base}/settings/reports`, permission: "settings.manage" },
      { label: "Savings", href: `${base}/settings/savings`, permission: "settings.manage" },
      { label: "Billing", href: `${base}/settings/billing`, permission: "settings.manage" },
      { label: "Outlets", href: `${base}/settings/outlets`, permission: "settings.manage" },
      { label: "Kitchens", href: `${base}/settings/kitchens`, permission: "settings.manage" },
      { label: "Staff Meals", href: `${base}/settings/staff-meals`, permission: "settings.manage" },
      { label: "Staff Shifts", href: `${base}/settings/shifts`, permission: "users.manage" },
      { label: "Users", href: `${base}/settings/users`, permission: "users.manage" },
      { label: "Invites", href: `${base}/invite`, permission: "users.manage" },
      { label: "Roles", href: `${base}/settings/roles`, permission: "roles.manage" },
    ],
  },
];

/** The responsibility required to access a given panel path, if any. */
export function permissionForPath(pathname: string): string | undefined {
  for (const link of QUICK_LINKS) {
    if (link.href === pathname) return link.permission;
  }
  for (const module of NAV_MODULES) {
    if (module.href && module.href === pathname) return module.permission;
    for (const link of module.links ?? []) {
      if (link.href === pathname) return link.permission;
    }
  }
  return undefined;
}
