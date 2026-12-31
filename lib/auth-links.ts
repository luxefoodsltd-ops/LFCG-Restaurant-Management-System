// Server-only helpers for building authentication links (invite + password
// recovery). Links carry the one-time token hash straight to our set-password
// page, where it is verified with `verifyOtp`. This avoids Supabase's verify →
// redirect round-trip, which does not play well with the cookie-based PKCE flow
// used by `@supabase/ssr` and is the usual reason these links fail to open.

import { headers } from "next/headers";

/** Base URL context (origin + set-password redirect) derived from the request. */
export async function authUrlContext(): Promise<{
  origin: string | null;
  redirectTo: string | undefined;
}> {
  const headerList = await headers();
  const host = headerList.get("host");
  if (!host) return { origin: null, redirectTo: undefined };
  const proto = headerList.get("x-forwarded-proto") ?? "https";
  const origin = `${proto}://${host}`;
  return { origin, redirectTo: `${origin}/restaurant/admin/set-password` };
}

/** Builds a `<origin>/restaurant/admin/set-password?token_hash=…&type=…` link. */
export function buildSetPasswordLink(
  origin: string,
  hashedToken: string | undefined,
  type: string,
): string | null {
  if (!hashedToken) return null;
  const url = new URL("/restaurant/admin/set-password", origin);
  url.searchParams.set("token_hash", hashedToken);
  url.searchParams.set("type", type);
  return url.toString();
}
