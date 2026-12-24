export type ServiceChargeChannel = "dineIn" | "takeaway" | "delivery";

export type ServiceChargeSettings = {
  enabled: string;
  chargeType: string;
  value: number;
  channels: Record<ServiceChargeChannel, boolean>;
};

/** Mirrors the defaults used on the Settings > Charges > Service page. */
export const SERVICE_CHARGE_DEFAULTS: ServiceChargeSettings = {
  enabled: "disabled",
  chargeType: "percentage",
  value: 5,
  channels: { dineIn: true, takeaway: false, delivery: true },
};

/** Maps an order channel label to its settings key. */
function channelKey(channel: string): ServiceChargeChannel {
  switch (channel) {
    case "takeaway":
      return "takeaway";
    case "delivery":
      return "delivery";
    default:
      return "dineIn";
  }
}

/**
 * Resolves the service charge to add for an order. A disabled setting — or a
 * channel the charge does not apply to — always resolves to zero so the charge
 * never appears once it is switched off.
 */
export function computeServiceCharge(
  subtotal: number,
  settings: ServiceChargeSettings | null | undefined,
  channel: string,
): number {
  if (!settings || settings.enabled !== "enabled") return 0;
  if (!settings.channels?.[channelKey(channel)]) return 0;
  const value = Number(settings.value) || 0;
  const amount =
    settings.chargeType === "fixed" ? value : subtotal * (value / 100);
  return Math.max(0, amount);
}

/** Label shown next to the charge, matching how the setting is configured. */
export function serviceChargeLabel(
  settings: ServiceChargeSettings | null | undefined,
): string {
  if (settings && settings.chargeType !== "fixed") {
    const value = Number(settings.value) || 0;
    return `Service charge (${value}%)`;
  }
  return "Service charge";
}
