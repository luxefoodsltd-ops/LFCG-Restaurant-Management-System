export type PanelUser = {
  id: string;
  fullName: string;
  email: string;
  role: string;
  avatarUrl?: string | null;
};

export type Restaurant = {
  id: string;
  name: string;
  slug: string;
  currency: string;
  address?: string | null;
  city?: string | null;
  phone?: string | null;
  email?: string | null;
  logoUrl?: string | null;
};

/** A business unit of an account (restaurant, food truck, kiosk…). */
export type Business = {
  id: string;
  name: string;
  type: string;
  address?: string | null;
  phone?: string | null;
  /** The unit's own logo, shown in the header and on printed receipts. */
  logoUrl?: string | null;
  /** The unit's cover image, shown on the guest ordering pages. */
  coverUrl?: string | null;
  /** A short human-readable opening-hours line for the unit. */
  openingHours?: string | null;
  /** URL slug for the unit's guest ordering link (/order/<slug>). */
  slug?: string | null;
  isActive: boolean;
};

export const BUSINESS_TYPES: { value: string; label: string; icon: string }[] = [
  { value: "restaurant", label: "Restaurant", icon: "UtensilsCrossed" },
  { value: "food_truck", label: "Tricycle (Food Truck)", icon: "Truck" },
  { value: "kiosk", label: "Kiosk", icon: "Store" },
];

export function businessTypeLabel(type: string) {
  return BUSINESS_TYPES.find((item) => item.value === type)?.label ?? type;
}
