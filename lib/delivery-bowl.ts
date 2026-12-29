/**
 * Shared helpers for the takeaway "delivery bowl" charge. This is the single
 * source of truth for how the charge is calculated so the POS cart, the saved
 * order and the receipt always agree.
 *
 * Rule (per unit, by unit price): for every item flagged "delivery bowl" on the
 * food item, sold on a configured channel, a bowl is charged. Items whose unit
 * price is at or above the threshold use the higher amount, cheaper items use
 * the lower amount. The charge is multiplied by the quantity.
 */

export type BowlChannel = "dineIn" | "takeaway" | "delivery";

export type DeliveryBowlSettings = {
  enabled: string;
  /** Unit price at or above which the higher bowl amount applies. */
  threshold: number;
  /** Amount charged per unit at or above the threshold. */
  highAmount: number;
  /** Amount charged per unit below the threshold. */
  lowAmount: number;
  /** Channels the charge applies to. */
  channels: Record<BowlChannel, boolean>;
};

/** Mirrors the defaults used on the Settings > Charges > Delivery Bowl page. */
export const DELIVERY_BOWL_DEFAULTS: DeliveryBowlSettings = {
  enabled: "enabled",
  threshold: 300,
  highAmount: 20,
  lowAmount: 10,
  channels: { dineIn: false, takeaway: true, delivery: false },
};

/** A single cart line the charge is calculated from. */
export type BowlLine = {
  unitPrice: number;
  quantity: number;
  /** Whether the food item was flagged to add a delivery bowl. */
  deliveryBowl?: boolean;
};

/** Maps an order channel label to its settings key. */
function channelKey(channel: string): BowlChannel {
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
 * Resolves the total delivery bowl charge for an order. A disabled setting, an
 * unmatched channel, or no flagged items always resolve to zero so the charge
 * never appears until it is switched on.
 */
export function computeDeliveryBowl(
  lines: BowlLine[],
  settings: DeliveryBowlSettings | null | undefined,
  channel: string,
): number {
  if (!settings || settings.enabled !== "enabled") return 0;
  if (!settings.channels?.[channelKey(channel)]) return 0;

  const threshold = Number(settings.threshold) || 0;
  const high = Math.max(0, Number(settings.highAmount) || 0);
  const low = Math.max(0, Number(settings.lowAmount) || 0);

  let total = 0;
  for (const line of lines) {
    if (!line.deliveryBowl) continue;
    const quantity = Math.max(0, Math.floor(Number(line.quantity) || 0));
    if (quantity === 0) continue;
    const perUnit = Number(line.unitPrice) >= threshold ? high : low;
    total += perUnit * quantity;
  }

  return Math.max(0, total);
}

/** Label shown next to the charge on carts and receipts. */
export function deliveryBowlLabel(): string {
  return "Delivery bowl";
}
