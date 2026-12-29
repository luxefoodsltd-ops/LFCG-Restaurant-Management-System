/**
 * "Method of preparation" options (e.g. No salt, No onions) that guests and
 * staff can pick when placing an order. The option list is configured by the
 * admin and stored in `app_settings` under the key below; this module is the
 * single source of truth for the defaults and the (de)serialisation helpers.
 */
export type PreparationSettings = {
  enabled: boolean;
  options: string[];
};

export const PREPARATION_SETTING_KEY = "preparation";

export const PREPARATION_DEFAULTS: PreparationSettings = {
  enabled: true,
  options: ["No salt", "No veg", "No onions", "No pepper", "No spices"],
};

/**
 * Trim, drop blanks and remove duplicates (case-insensitively) so a chosen
 * list is always clean and safe to store or render.
 */
export function normalisePreparation(
  values: string[] | null | undefined,
): string[] {
  if (!values) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const value = String(raw ?? "").trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(value);
  }
  return out;
}

/** Join the chosen options into the single string stored on an order. */
export function formatPreparation(
  values: string[] | null | undefined,
): string | null {
  const list = normalisePreparation(values);
  return list.length ? list.join(", ") : null;
}

/** Split a stored preparation string back into individual options. */
export function parsePreparation(value: string | null | undefined): string[] {
  if (!value) return [];
  return normalisePreparation(value.split(","));
}

/** Label shown on carts and receipts. */
export function preparationLabel(): string {
  return "Preparation";
}
