import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PanelUserProvider } from "@/components/providers/panel-user-provider";
import { CurrencyProvider } from "@/components/providers/currency-provider";
import { BusinessProvider } from "@/components/providers/business-provider";
import { ToastProvider } from "@/components/providers/toast-provider";
import { OrdersProvider } from "@/components/providers/orders-provider";
import { AppShell } from "@/components/shell/app-shell";
import { IdleLogout } from "@/components/shell/idle-logout";
import { resolvePermissions, isCrossBusinessRole, type RolePermissionRow } from "@/lib/permissions";
import type { PanelUser, Restaurant } from "@/lib/types";

export default async function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/restaurant/admin/login");
  }

  const metadata = user.user_metadata ?? {};

  // Resolve the real restaurant the signed-in user belongs to (RLS-scoped).
  const { data: restaurantRow } = await supabase
    .from("restaurants")
    .select("id, name, slug, currency, address, city, phone, email, owner_id")
    .limit(1)
    .maybeSingle();

  const restaurantId =
    (restaurantRow?.id as string) ??
    (metadata.restaurant_id as string) ??
    null;

  // A signed-in user with no linked restaurant has no tenant to scope to. Sending
  // them back to sign-in avoids running the whole panel against a placeholder id.
  if (!restaurantId) {
    redirect("/restaurant/admin/login");
  }

  // The member's role is the authoritative source of their responsibilities.
  const { data: membership } = await supabase
    .from("restaurant_members")
    .select("role, business_id")
    .eq("restaurant_id", restaurantId)
    .eq("user_id", user.id)
    .maybeSingle();

  const isOwner =
    (restaurantRow?.owner_id as string | null) === user.id;

  const role =
    (membership?.role as string) ??
    (isOwner ? "Owner" : undefined) ??
    (metadata.role as string) ??
    (restaurantRow?.owner_id ? "staff" : "Owner");

  // Only Owner/Admin may reach every business; everyone else is locked to the
  // single business assigned to their membership (null = not yet assigned).
  const crossBusiness = isOwner || isCrossBusinessRole(role);
  const memberBusinessId =
    (membership?.business_id as string | null) ?? null;
  const scopedBusinessId = crossBusiness ? null : memberBusinessId;
  const businessBlocked = !crossBusiness && !memberBusinessId;

  // Load the role definitions so custom responsibilities take effect.
  const { data: roleRows } = await supabase
    .from("roles")
    .select("name, permissions")
    .eq("restaurant_id", restaurantId);

  const permissions = resolvePermissions(
    role,
    (roleRows ?? []) as RolePermissionRow[],
  );

  const panelUser: PanelUser = {
    id: user.id,
    email: user.email ?? "",
    fullName:
      (metadata.full_name as string) ??
      (metadata.name as string) ??
      user.email?.split("@")[0] ??
      "User",
    role,
    avatarUrl: (metadata.avatar_url as string) ?? null,
  };

  const restaurant: Restaurant = {
    id: restaurantId,
    name:
      (restaurantRow?.name as string) ??
      (metadata.restaurant_name as string) ??
      "Luxe Foods Limited",
    slug:
      (restaurantRow?.slug as string) ??
      (metadata.restaurant_slug as string) ??
      "luxefoodsltd",
    currency:
      (restaurantRow?.currency as string) ??
      (metadata.currency as string) ??
      "SLE",
    address: (restaurantRow?.address as string) ?? null,
    city: (restaurantRow?.city as string) ?? null,
    phone: (restaurantRow?.phone as string) ?? null,
    email: (restaurantRow?.email as string) ?? null,
  };

  return (
    <PanelUserProvider user={panelUser} restaurant={restaurant} permissions={permissions}>
      <CurrencyProvider initialCurrency={restaurant.currency}>
        <BusinessProvider
          scopedBusinessId={scopedBusinessId}
          canSwitch={crossBusiness}
          blocked={businessBlocked}
        >
          <ToastProvider>
            <OrdersProvider>
              <AppShell>{children}</AppShell>
              <IdleLogout />
            </OrdersProvider>
          </ToastProvider>
        </BusinessProvider>
      </CurrencyProvider>
    </PanelUserProvider>
  );
}
