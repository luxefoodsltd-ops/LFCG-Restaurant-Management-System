// Shared role / permission (responsibility) model for the restaurant panel.
// A "responsibility" is a single capability a role may be granted. Roles are
// stored in the `roles` table (name + permissions jsonb) and users are linked
// to a role by name through `restaurant_members.role`.

export type PermissionId = string;

export type PermissionDefinition = {
  id: PermissionId;
  label: string;
  group: string;
};

/** Every capability the panel understands, grouped for the roles editor. */
export const PERMISSIONS: PermissionDefinition[] = [
  { id: "dashboard.view", label: "View dashboard", group: "Overview" },

  { id: "pos.use", label: "Use point of sale (POS)", group: "Sales & Operations" },
  { id: "kds.view", label: "View kitchen display (KDS)", group: "Sales & Operations" },
  { id: "orders.manage", label: "Manage orders", group: "Sales & Operations" },
  { id: "receipts.view", label: "View & print receipts", group: "Sales & Operations" },
  { id: "tables.manage", label: "Manage tables", group: "Sales & Operations" },
  { id: "qr.manage", label: "Manage QR codes", group: "Sales & Operations" },

  { id: "menu.manage", label: "Manage menu (items, categories, images)", group: "Menu" },

  { id: "inventory.manage", label: "Manage inventory & stock", group: "Inventory" },

  { id: "charges.manage", label: "Manage charges & taxes", group: "Charges & Taxes" },

  { id: "customers.manage", label: "Manage customers, loyalty & coupons", group: "Customers" },

  { id: "reports.view", label: "View reports & analytics", group: "Reports" },

  { id: "savings.manage", label: "Manage savings, deposits, withdrawals & payroll", group: "Finance" },

  { id: "signage.manage", label: "Manage digital signage", group: "Digital Signage" },

  { id: "settings.manage", label: "Manage settings", group: "Administration" },
  { id: "users.manage", label: "Manage users & invitations", group: "Administration" },
  { id: "roles.manage", label: "Manage roles & responsibilities", group: "Administration" },
];

/** Grouped permissions in display order. */
export const PERMISSION_GROUPS: { group: string; permissions: PermissionDefinition[] }[] =
  (() => {
    const order: string[] = [];
    const map = new Map<string, PermissionDefinition[]>();
    for (const permission of PERMISSIONS) {
      if (!map.has(permission.group)) {
        map.set(permission.group, []);
        order.push(permission.group);
      }
      map.get(permission.group)!.push(permission);
    }
    return order.map((group) => ({ group, permissions: map.get(group)! }));
  })();

export const ALL_PERMISSION_IDS: PermissionId[] = PERMISSIONS.map((p) => p.id);

function withoutRoleManagement(): PermissionId[] {
  return ALL_PERMISSION_IDS.filter((id) => id !== "roles.manage");
}

/** Built-in default responsibilities used for seeded roles and as a fallback. */
export const DEFAULT_ROLE_PERMISSIONS: Record<string, PermissionId[]> = {
  owner: [...ALL_PERMISSION_IDS],
  admin: [...ALL_PERMISSION_IDS],
  manager: withoutRoleManagement(),
  cashier: [
    "dashboard.view",
    "pos.use",
    "orders.manage",
    "receipts.view",
    "tables.manage",
    "qr.manage",
    "customers.manage",
  ],
  server: ["dashboard.view", "pos.use", "orders.manage", "tables.manage", "kds.view"],
  kitchen: ["dashboard.view", "kds.view"],
  staff: ["dashboard.view", "pos.use"],
};

/** Ordered list of built-in role names shown in pickers before custom roles. */
export const BUILT_IN_ROLES = ["Owner", "Admin", "Manager", "Cashier", "Server", "Kitchen"];

/**
 * Roles that are NOT bound to a single business: they may view and switch
 * across every business in the account, and they are exempt from the
 * cash-handover-before-sign-out flow.
 */
export function isCrossBusinessRole(role: string | null | undefined): boolean {
  const key = (role ?? "").trim().toLowerCase();
  return key === "owner" || key === "admin";
}

export type RolePermissionRow = {
  name: string;
  permissions: string[] | null;
};

/**
 * Resolves the effective responsibilities for a role name. Database rows win
 * over the built-in defaults; the Owner role always receives every permission
 * so the account can never lock itself out.
 */
export function resolvePermissions(
  roleName: string | null | undefined,
  roleRows: RolePermissionRow[] = [],
): PermissionId[] {
  const key = (roleName ?? "").trim().toLowerCase();
  if (!key) return [...DEFAULT_ROLE_PERMISSIONS.staff];
  if (key === "owner") return [...ALL_PERMISSION_IDS];

  const match = roleRows.find((row) => (row.name ?? "").trim().toLowerCase() === key);
  if (match) {
    const list = Array.isArray(match.permissions) ? match.permissions : [];
    return list.filter((id) => ALL_PERMISSION_IDS.includes(id));
  }

  const fallback = DEFAULT_ROLE_PERMISSIONS[key];
  if (fallback) return [...fallback];

  // Unknown custom role with no stored responsibilities → minimal safe access.
  return ["dashboard.view"];
}

/** True when the permission set grants the requested capability. */
export function hasPermission(
  permissions: string[] | null | undefined,
  required?: string | null,
): boolean {
  if (!required) return true;
  return Boolean(permissions?.includes(required));
}

/** Human-friendly label for a permission id (falls back to the raw id). */
export function permissionLabel(id: string): string {
  return PERMISSIONS.find((p) => p.id === id)?.label ?? id;
}
