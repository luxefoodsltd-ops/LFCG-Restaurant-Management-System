"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Banknote,
  Bell,
  Building2,
  Check,
  ChevronDown,
  KeyRound,
  LogOut,
  Menu,
  Search,
  ShieldX,
  Sparkles,
  X,
} from "lucide-react";
import {
  NAV_MODULES,
  QUICK_LINKS,
  permissionForPath,
  type NavModule,
} from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { hasPermission, isCrossBusinessRole } from "@/lib/permissions";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useOrders } from "@/components/providers/orders-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { CashDrawerSignOutModal } from "@/components/cash-drawer/sign-out-modal";
import { createClient } from "@/lib/supabase/client";
import { businessTypeLabel } from "@/lib/types";
import { formatCurrency } from "@/lib/format";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { useToast } from "@/components/providers/toast-provider";

function isModuleActive(module: NavModule, pathname: string) {
  if (module.href) return pathname === module.href;
  return module.links?.some((link) => pathname === link.href) ?? false;
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { restaurant, permissions } = usePanelUser();
  const { activeBusiness } = useActiveBusiness();
  const { unattendedCount } = useOrders();
  const [openModules, setOpenModules] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    NAV_MODULES.forEach((module) => {
      initial[module.id] = isModuleActive(module, pathname);
    });
    return initial;
  });

  const allowed = (permission?: string) => hasPermission(permissions, permission);

  const quickLinks = QUICK_LINKS.filter((link) => allowed(link.permission));
  const modules = NAV_MODULES.map((module) =>
    module.links
      ? { ...module, links: module.links.filter((link) => allowed(link.permission)) }
      : module,
  ).filter((module) =>
    module.href ? allowed(module.permission) : (module.links?.length ?? 0) > 0,
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-5 py-5">
        {activeBusiness?.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={activeBusiness.logoUrl}
            alt={`${activeBusiness.name} logo`}
            className="h-9 w-9 shrink-0 rounded-xl border border-border object-cover"
          />
        ) : (
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-white">
            <Sparkles className="h-5 w-5" />
          </span>
        )}
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-semibold text-foreground">
            {activeBusiness?.name ?? restaurant?.name ?? "Luxe Foods Limited"}
          </p>
          <p className="truncate text-xs text-muted">
            {activeBusiness
              ? businessTypeLabel(activeBusiness.type)
              : restaurant?.name ?? "Restaurant Panel"}
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-muted">
          Quick Links
        </p>
        {QUICK_LINKS.map((link) => (
          <Link
            key={`${link.label}-${link.href}`}
            href={link.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center rounded-xl px-3 py-2 text-sm transition-colors",
              pathname === link.href
                ? "bg-primary-light font-medium text-primary"
                : "text-muted hover:bg-background hover:text-foreground",
            )}
          >
            {link.label}
          </Link>
        ))}

        <p className="px-3 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-wider text-muted">
          Modules
        </p>

        {modules.map((module) => {
          const Icon = module.icon;
          const active = isModuleActive(module, pathname);

          if (module.href) {
            return (
              <Link
                key={module.id}
                href={module.href}
                onClick={onNavigate}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                  active
                    ? "bg-primary-light font-medium text-primary"
                    : "text-muted hover:bg-background hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {module.label}
              </Link>
            );
          }

          const isOpen = openModules[module.id] ?? active;

          return (
            <div key={module.id}>
              <button
                type="button"
                onClick={() =>
                  setOpenModules((prev) => ({
                    ...prev,
                    [module.id]: !isOpen,
                  }))
                }
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
                  active
                    ? "font-medium text-primary"
                    : "text-muted hover:bg-background hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="flex-1 text-left">{module.label}</span>
                <ChevronDown
                  className={cn(
                    "h-4 w-4 transition-transform",
                    isOpen && "rotate-180",
                  )}
                />
              </button>
              {isOpen ? (
                <div className="mb-1 ml-6 space-y-0.5 border-l border-border pl-3">
                  {module.links?.map((link) => {
                    const count = link.badge === "orders" ? unattendedCount : 0;
                    return (
                      <Link
                        key={link.href}
                        href={link.href}
                        onClick={onNavigate}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-sm transition-colors",
                          pathname === link.href
                            ? "bg-primary-light font-medium text-primary"
                            : count > 0
                              ? "font-medium text-danger hover:text-danger"
                              : "text-muted hover:text-foreground",
                        )}
                      >
                        <span className="truncate">{link.label}</span>
                        {count > 0 ? (
                          <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-danger px-1.5 text-[10px] font-semibold leading-none text-white">
                            {count > 99 ? "99+" : count}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>
    </div>
  );
}

function AccessDenied() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="max-w-md rounded-2xl border border-border bg-surface p-8 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-danger">
          <ShieldX className="h-6 w-6" />
        </span>
        <h2 className="mt-4 text-lg font-semibold text-foreground">
          Access restricted
        </h2>
        <p className="mt-1 text-sm text-muted">
          Your role does not include this responsibility. Ask an administrator to
          grant it from Settings &rsaquo; Roles.
        </p>
      </div>
    </div>
  );
}

type HandoverEntry = {
  user_name: string | null;
  user_email: string | null;
  cash_amount: number | string | null;
  mobile_money_amount: number | string | null;
  note: string | null;
  created_at: string;
};

export function AppShell({ children }: { children: ReactNode }) {
  const { user, restaurant, permissions } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const pathname = usePathname();
  const requiredPermission = permissionForPath(pathname);
  const canAccess = hasPermission(permissions, requiredPermission);
  const {
    notifications,
    unreadCount,
    markAllRead,
    dismissNotification,
    clearNotifications,
  } = useOrders();
  const {
    businesses,
    activeBusiness,
    setActiveBusiness,
    canSwitch,
    blocked,
    loading: businessLoading,
  } = useActiveBusiness();
  const { toast } = useToast();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [bizOpen, setBizOpen] = useState(false);
  const [cashOpen, setCashOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);
  const [handover, setHandover] = useState<HandoverEntry | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  // Show the cash float the previous user left behind when someone else logs in.
  useEffect(() => {
    if (!restaurantId || !user?.email) return;
    const supabase = createClient();
    let active = true;
    let query = supabase
      .from("cash_drawer_entries")
      .select("user_name, user_email, cash_amount, mobile_money_amount, note, created_at")
      .eq("restaurant_id", restaurantId);
    query = activeBusiness?.id
      ? query.eq("business_id", activeBusiness.id)
      : query.is("business_id", null);
    void query
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        const row = data as HandoverEntry | null;
        if (row && row.user_email && row.user_email !== user.email) {
          setHandover(row);
        }
      });
    return () => {
      active = false;
    };
  }, [restaurantId, user?.email, activeBusiness?.id]);

  function toggleNotifications() {
    setNotifOpen((open) => {
      if (!open) markAllRead();
      return !open;
    });
  }

  // Owner/Admin roles are exempt from the cash-handover-before-sign-out flow.
  const isAdminUser = isCrossBusinessRole(user?.role);

  async function signOutNow() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/restaurant/admin/login");
    router.refresh();
  }

  function requestSignOut() {
    setMenuOpen(false);
    setNotifOpen(false);
    setBizOpen(false);
    if (isAdminUser) {
      void signOutNow();
      return;
    }
    setCashOpen(true);
  }

  async function recordHandoverAndSignOut(input: {
    cashAmount: number;
    mobileMoneyAmount: number;
    note: string;
  }) {
    const supabase = createClient();
    if (restaurantId) {
      await supabase.from("cash_drawer_entries").insert({
        restaurant_id: restaurantId,
        business_id: activeBusiness?.id ?? null,
        user_id: user?.id ?? null,
        user_name: user?.fullName ?? null,
        user_email: user?.email ?? null,
        cash_amount: input.cashAmount,
        mobile_money_amount: input.mobileMoneyAmount,
        note: input.note.trim() || null,
      });
    }
    await supabase.auth.signOut();
    router.replace("/restaurant/admin/login");
    router.refresh();
  }

  function openChangePassword() {
    setMenuOpen(false);
    setNewPassword("");
    setConfirmPassword("");
    setPwError(null);
    setPwOpen(true);
  }

  async function changePassword() {
    setPwError(null);
    if (newPassword.length < 6) {
      setPwError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("The two passwords do not match.");
      return;
    }
    setPwSaving(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) {
        setPwError(error.message);
        return;
      }
      toast("Password updated.", "success");
      setPwOpen(false);
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPwError(err instanceof Error ? err.message : String(err));
    } finally {
      setPwSaving(false);
    }
  }

  const initials = (user?.fullName ?? "User")
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  // A non-admin user with no business assigned has no access to any data.
  if (blocked && !businessLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="max-w-md rounded-2xl border border-border bg-surface p-8 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
            <Building2 className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-foreground">
            No business assigned
          </h2>
          <p className="mt-1 text-sm text-muted">
            Your account is not linked to a business yet, so there is nothing to
            show. Ask an administrator to assign you to a business from Settings
            &rsaquo; Users.
          </p>
          <button
            type="button"
            onClick={() => void signOutNow()}
            className="mt-6 inline-flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm text-foreground hover:bg-background"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-64 shrink-0 border-r border-border bg-sidebar lg:block">
        <SidebarContent />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="absolute left-0 top-0 h-full w-64 border-r border-border bg-sidebar">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1 text-muted hover:bg-background"
            >
              <X className="h-4 w-4" />
            </button>
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-surface px-4 lg:px-6">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-muted hover:bg-background lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="relative hidden max-w-md flex-1 md:block">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              placeholder="Search orders, items, customers…"
              className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
            />
          </div>

          <div className="ml-auto flex items-center gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => canSwitch && setBizOpen((v) => !v)}
                disabled={!canSwitch}
                className={cn(
                  "flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-left",
                  canSwitch ? "hover:bg-background" : "cursor-default",
                )}
                aria-label={canSwitch ? "Switch business" : "Active business"}
              >
                {activeBusiness?.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeBusiness.logoUrl}
                    alt=""
                    className="h-6 w-6 shrink-0 rounded-md border border-border object-cover"
                  />
                ) : (
                  <Building2 className="h-4 w-4 text-primary" />
                )}
                <span className="hidden leading-tight sm:block">
                  <span className="block text-xs font-medium text-foreground">
                    {activeBusiness?.name ?? "Business"}
                  </span>
                  <span className="block text-[10px] text-muted">
                    {activeBusiness ? businessTypeLabel(activeBusiness.type) : "Select a business"}
                  </span>
                </span>
                {canSwitch ? (
                  <ChevronDown className="h-4 w-4 text-muted" />
                ) : null}
              </button>

              {bizOpen && canSwitch ? (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setBizOpen(false)} />
                  <div className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-xl border border-border bg-surface shadow-lg">
                    <div className="border-b border-border px-4 py-3">
                      <p className="text-sm font-semibold text-foreground">Businesses</p>
                      <p className="text-xs text-muted">
                        Switch the active business unit.
                      </p>
                    </div>
                    <div className="max-h-80 overflow-y-auto p-1">
                      {businesses.length === 0 ? (
                        <p className="px-3 py-6 text-center text-sm text-muted">
                          No businesses yet. Add one from Settings &rsaquo; Businesses.
                        </p>
                      ) : (
                        businesses.map((business) => {
                          const active = business.id === activeBusiness?.id;
                          return (
                            <button
                              key={business.id}
                              type="button"
                              onClick={() => {
                                setActiveBusiness(business.id);
                                setBizOpen(false);
                              }}
                              className={cn(
                                "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm",
                                active
                                  ? "bg-primary-light text-primary"
                                  : "text-foreground hover:bg-background",
                              )}
                            >
                              {business.logoUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={business.logoUrl}
                                  alt=""
                                  className="h-5 w-5 shrink-0 rounded-md border border-border object-cover"
                                />
                              ) : (
                                <Building2 className="h-4 w-4 shrink-0" />
                              )}
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium">
                                  {business.name}
                                </span>
                                <span className="block text-[10px] text-muted">
                                  {businessTypeLabel(business.type)}
                                </span>
                              </span>
                              {active ? <Check className="h-4 w-4 shrink-0" /> : null}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                </>
              ) : null}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={toggleNotifications}
                className="relative rounded-xl border border-border p-2 text-muted hover:bg-background"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold leading-none text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                ) : null}
              </button>

              {notifOpen ? (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setNotifOpen(false)}
                  />
                  <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-border bg-surface shadow-lg">
                    <div className="flex items-center justify-between border-b border-border px-4 py-3">
                      <span className="text-sm font-semibold text-foreground">
                        Notifications
                      </span>
                      {notifications.length > 0 ? (
                        <button
                          type="button"
                          onClick={clearNotifications}
                          className="text-xs font-medium text-muted hover:text-foreground"
                        >
                          Clear all
                        </button>
                      ) : null}
                    </div>
                    <div className="max-h-80 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-8 text-center text-sm text-muted">
                          No notifications yet. New orders will appear here.
                        </p>
                      ) : (
                        notifications.map((item) => (
                          <div
                            key={item.id}
                            className={cn(
                              "flex items-start gap-3 border-b border-border px-4 py-3 last:border-0",
                              !item.read && "bg-primary-light",
                            )}
                          >
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                              <Bell className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-foreground">
                                {item.title}
                              </p>
                              <p className="truncate text-xs text-muted">
                                {item.body}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => dismissNotification(item.id)}
                              className="rounded-lg p-1 text-muted hover:bg-background"
                              aria-label="Dismiss notification"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              ) : null}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-xl border border-border py-1.5 pl-1.5 pr-3 hover:bg-background"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-white">
                  {initials}
                </span>
                <span className="hidden text-left leading-tight sm:block">
                  <span className="block text-xs font-medium text-foreground">
                    {user?.fullName ?? "User"}
                  </span>
                  <span className="block text-[10px] text-muted">
                    {user?.role ?? "Owner"}
                  </span>
                </span>
                <ChevronDown className="h-4 w-4 text-muted" />
              </button>

              {menuOpen ? (
                <div className="absolute right-0 mt-2 w-44 rounded-xl border border-border bg-surface p-1 shadow-lg">
                  <button
                    type="button"
                    onClick={openChangePassword}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-background"
                  >
                    <KeyRound className="h-4 w-4" />
                    Change password
                  </button>
                  <button
                    type="button"
                    onClick={requestSignOut}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-foreground hover:bg-background"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        {handover && !bannerDismissed ? (
          <div className="border-b border-amber-200 bg-amber-50 px-4 py-3 lg:px-6">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
                <Banknote className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium text-amber-900">
                  Cash handover from {handover.user_name ?? "the previous user"}
                  {handover.user_email ? ` (${handover.user_email})` : ""}
                </p>
                <p className="text-amber-800">
                  Left in cash tray:{" "}
                  <span className="font-semibold">
                    {formatCurrency(Number(handover.cash_amount ?? 0))}
                  </span>{" "}
                  · Mobile money:{" "}
                  <span className="font-semibold">
                    {formatCurrency(Number(handover.mobile_money_amount ?? 0))}
                  </span>
                  {handover.note ? ` · ${handover.note}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dismiss"
                className="rounded-lg p-1 text-amber-700 hover:bg-amber-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : null}

        <main className="flex-1 p-4 lg:p-6">
          {canAccess ? children : <AccessDenied />}
        </main>
      </div>

      <CashDrawerSignOutModal
        open={cashOpen}
        onClose={() => setCashOpen(false)}
        onConfirm={recordHandoverAndSignOut}
      />

      <Modal
        open={pwOpen}
        onClose={() => {
          if (!pwSaving) setPwOpen(false);
        }}
        title="Change password"
        description="Choose a new password for your account."
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setPwOpen(false)}
              disabled={pwSaving}
            >
              Cancel
            </Button>
            <Button onClick={() => void changePassword()} disabled={pwSaving}>
              {pwSaving ? "Updating…" : "Update password"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="New password" hint="At least 6 characters.">
            <Input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
              placeholder="Enter a new password"
            />
          </Field>
          <Field label="Confirm new password">
            <Input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              placeholder="Re-enter the new password"
            />
          </Field>
          {pwError ? <p className="text-sm text-danger">{pwError}</p> : null}
        </div>
      </Modal>
    </div>
  );
}
