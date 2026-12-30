import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePayoutStatus, verifyMonimeWebhook } from "@/lib/monime";

// Always hit the database — every call is a live status update.
export const dynamic = "force-dynamic";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

/** Pulls the payout id out of the several shapes a Monime event may use. */
function payoutIdFrom(event: Record<string, unknown>): string | null {
  const candidates = [
    asRecord(event.data).id,
    asRecord(asRecord(event.result)).id,
    asRecord(event.payout).id,
    event.id,
    event.payoutId,
  ];
  const found = candidates.find((value) => typeof value === "string");
  return typeof found === "string" ? found : null;
}

function statusFrom(event: Record<string, unknown>): string {
  const candidates = [
    asRecord(event.data).status,
    asRecord(asRecord(event.result)).status,
    asRecord(event.payout).status,
    event.status,
  ];
  const found = candidates.find((value) => typeof value === "string");
  return normalizePayoutStatus(found);
}

/**
 * Receives Monime payout status changes and updates the matching ledger row.
 * The payout id (`payout_reference`) is the key, so this never needs to trust
 * anything else in the payload.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  const signature =
    request.headers.get("monime-signature") ??
    request.headers.get("x-monime-signature");

  if (!verifyMonimeWebhook(raw, signature)) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }

  let event: Record<string, unknown> = {};
  try {
    event = asRecord(JSON.parse(raw || "{}"));
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const payoutId = payoutIdFrom(event);
  if (!payoutId) {
    // Nothing to reconcile — acknowledge so Monime stops retrying.
    return NextResponse.json({ ok: true, ignored: true });
  }

  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("savings_withdrawals")
      .select("id")
      .eq("payout_reference", payoutId)
      .maybeSingle();

    const row = data as { id: string } | null;
    if (row) {
      const status = statusFrom(event);
      await admin
        .from("savings_withdrawals")
        .update({
          payout_status: status,
          payout_error: status === "failed" ? "Payout failed at the provider." : null,
        })
        .eq("id", row.id);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
}
