// Server-only client for the Monime Payout API (Sierra Leone).
//
// Monime disburses funds out of a business "Space" financial account to a bank
// account, mobile-money wallet or digital wallet. Docs:
//   POST https://api.monime.io/v1/payouts
//   GET  https://api.monime.io/v1/payouts/{id}
//
// This module must never be imported into a client component — it reads the
// secret access token from the environment. Client code goes through the
// payroll server actions instead.

import { createHmac, timingSafeEqual } from "node:crypto";

const DEFAULT_BASE_URL = "https://api.monime.io/v1";
const DEFAULT_VERSION = "caph.2025-08-23";

export const MONIME_STATUSES = [
  "pending",
  "processing",
  "completed",
  "failed",
  "cancelled",
] as const;

export type MonimePayoutStatus = (typeof MONIME_STATUSES)[number] | "pending";

/** True once the secret token + space id are configured (test or live). */
export function isMonimeConfigured(): boolean {
  return Boolean(process.env.MONIME_SECRET_KEY && process.env.MONIME_SPACE_ID);
}

/** Which Monime environment the configured token points at. */
export function monimeEnvironment(): "test" | "live" {
  return (process.env.MONIME_ENV ?? "test").toLowerCase() === "live"
    ? "live"
    : "test";
}

function baseUrl(): string {
  return (process.env.MONIME_BASE_URL ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

/** Coerces Monime's raw status into the set the panel understands. */
export function normalizePayoutStatus(raw: unknown): MonimePayoutStatus {
  const value = typeof raw === "string" ? raw.toLowerCase() : "";
  return (MONIME_STATUSES as readonly string[]).includes(value)
    ? (value as MonimePayoutStatus)
    : "pending";
}

/**
 * Builds the Monime `destination` object from an employee's stored details.
 * Every variant carries a `providerId` (see docs: POST /v1/payouts → destination):
 *   momo   → { type, providerId, phoneNumber }
 *   bank   → { type, providerId, accountNumber }
 *   wallet → { type, providerId, walletId }
 */
export function buildMonimeDestination(input: {
  method: string;
  accountNumber: string;
  provider?: string | null;
}): Record<string, unknown> {
  const providerId = input.provider?.trim();
  if (input.method === "momo") {
    return { type: "momo", providerId, phoneNumber: input.accountNumber };
  }
  if (input.method === "wallet") {
    return { type: "wallet", providerId, walletId: input.accountNumber };
  }
  return { type: "bank", providerId, accountNumber: input.accountNumber };
}

export type MonimePayoutResult = {
  status: MonimePayoutStatus;
  reference: string | null;
};

export type CreateMonimePayoutInput = {
  amount: number;
  currency?: string;
  destination: Record<string, unknown>;
  idempotencyKey: string;
  financialAccountId?: string | null;
  metadata?: Record<string, unknown>;
};

function monimeHeaders(idempotencyKey: string): Record<string, string> {
  return {
    Authorization: `Bearer ${process.env.MONIME_SECRET_KEY ?? ""}`,
    "Content-Type": "application/json",
    "Monime-Space-Id": process.env.MONIME_SPACE_ID ?? "",
    "Monime-Version": process.env.MONIME_VERSION ?? DEFAULT_VERSION,
    "Idempotency-Key": idempotencyKey,
  };
}

function extractError(payload: unknown, status: number): string {
  const record = asRecord(payload);
  const messages = Array.isArray(record.messages) ? record.messages : [];
  const first = messages.find((message) => typeof message === "string");
  if (typeof first === "string") return first;
  if (typeof record.message === "string") return record.message;
  if (typeof record.error === "string") return record.error;
  return `Monime request failed (HTTP ${status}).`;
}

function parseResult(payload: unknown): MonimePayoutResult {
  const record = asRecord(payload);
  const result = asRecord(record.result);
  return {
    status: normalizePayoutStatus(result.status),
    reference: typeof result.id === "string" ? result.id : null,
  };
}

/** Initiates a payout from the business financial account to a destination. */
export async function createMonimePayout(
  input: CreateMonimePayoutInput,
): Promise<MonimePayoutResult> {
  if (!isMonimeConfigured()) {
    throw new Error(
      "Monime is not configured. Add MONIME_SECRET_KEY and MONIME_SPACE_ID.",
    );
  }

  const body: Record<string, unknown> = {
    amount: { currency: input.currency ?? "SLE", value: input.amount },
    destination: input.destination,
  };
  // Monime rejects empty objects, so only attach metadata when it has keys.
  if (input.metadata && Object.keys(input.metadata).length > 0) {
    body.metadata = input.metadata;
  }
  // Falls back to the Space's main financial account when none is given.
  const financialAccountId =
    input.financialAccountId ?? process.env.MONIME_FINANCIAL_ACCOUNT_ID;
  if (financialAccountId) {
    body.source = { financialAccountId };
  }

  const response = await fetch(`${baseUrl()}/payouts`, {
    method: "POST",
    headers: monimeHeaders(input.idempotencyKey),
    body: JSON.stringify(body),
    cache: "no-store",
  });

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(extractError(payload, response.status));
  }
  return parseResult(payload);
}

/** Reconciles a payout's current status. */
export async function getMonimePayout(
  id: string,
): Promise<MonimePayoutResult> {
  if (!isMonimeConfigured()) {
    throw new Error(
      "Monime is not configured. Add MONIME_SECRET_KEY and MONIME_SPACE_ID.",
    );
  }

  const response = await fetch(`${baseUrl()}/payouts/${encodeURIComponent(id)}`, {
    method: "GET",
    headers: monimeHeaders(`get-${id}`),
    cache: "no-store",
  });

  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new Error(extractError(payload, response.status));
  }
  return parseResult(payload);
}

/**
 * Verifies a Monime webhook signature (HMAC-SHA256 of the raw body, hex).
 * When MONIME_WEBHOOK_SECRET is not set the check is skipped so the integration
 * still works in development / before webhooks are configured.
 */
export function verifyMonimeWebhook(
  rawBody: string,
  signature: string | null,
): boolean {
  const secret = process.env.MONIME_WEBHOOK_SECRET;
  if (!secret) return true;
  if (!signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const provided = signature.replace(/^sha256=/i, "").trim();
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
