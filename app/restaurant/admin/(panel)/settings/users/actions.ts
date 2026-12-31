"use server";

import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { isCrossBusinessRole } from "@/lib/permissions";
import { inviteEmail, isEmailConfigured, sendEmail } from "@/lib/email";

export type UserActionResult = { error: string | null; inviteLink?: string | null };

type StaffInput = {
  restaurantId: string;
  businessId: string | null;
  fullName: string;
  email: string;
  role: string;
  /** Where a live payroll payout is sent (all optional). */
  payoutMethod?: string | null;
  payoutAccountNumber?: string | null;
  payoutAccountName?: string | null;
  payoutProvider?: string | null;
  payoutCurrency?: string | null;
};

/** Normalises the payout destination fields for storage. */
function payoutFields(input: StaffInput) {
  return {
    payout_method: input.payoutMethod?.trim() || null,
    payout_account_number: input.payoutAccountNumber?.trim() || null,
    payout_account_name: input.payoutAccountName?.trim() || null,
    payout_provider: input.payoutProvider?.trim() || null,
    payout_currency: input.payoutCurrency?.trim() || "SLE",
  };
}

/**
 * Every non-admin member must be tied to exactly one business. Owner/Admin
 * roles are cross-business and therefore need no assignment.
 */
function assertAssignment(role: string, businessId: string | null): string | null {
  if (isCrossBusinessRole(role)) return null;
  if (!businessId) return "Select the business this user is allowed to access.";
  return null;
}

/** Confirms the caller is signed in and belongs to the restaurant. */
async function requireMember(restaurantId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: "You must be signed in to manage users." as string | null };
  }
  const admin = createAdminClient();
  const { data: membership } = await admin
    .from("restaurant_members")
    .select("id")
    .eq("restaurant_id", restaurantId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership) {
    return { error: "You do not have access to this restaurant." as string | null };
  }
  return { error: null as string | null };
}

/** Base URL context (origin + set-password redirect) derived from the request. */
async function authUrlContext(): Promise<{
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

/**
 * Builds a link that carries the one-time token hash straight to our set-password
 * page, where it is verified with `verifyOtp`. This avoids Supabase's verify →
 * redirect round-trip, which does not play well with the cookie-based PKCE flow
 * used by `@supabase/ssr` and is the usual reason invite links fail to open.
 */
function buildSetPasswordLink(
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

/** Friendly restaurant name for the invitation email body. */
async function fetchRestaurantName(
  admin: ReturnType<typeof createAdminClient>,
  restaurantId: string,
): Promise<string> {
  const { data } = await admin
    .from("restaurants")
    .select("name")
    .eq("id", restaurantId)
    .maybeSingle();
  return (data?.name as string | undefined) ?? "Luxe Foods Limited";
}

/**
 * Creates (or re-links) the account and returns a shareable action link without
 * sending any email. Used when Supabase cannot deliver the invite email — most
 * often because a project has no custom SMTP provider configured — so the admin
 * can still onboard the person by sharing the link directly.
 */
async function generateFallbackInviteLink(
  admin: ReturnType<typeof createAdminClient>,
  email: string,
  data: Record<string, unknown>,
  origin: string | null,
): Promise<{ userId: string | null; link: string | null }> {
  const invite = await admin.auth.admin.generateLink({
    type: "invite",
    email,
    options: { data },
  });
  if (!invite.error && invite.data) {
    const props = invite.data.properties;
    return {
      userId: invite.data.user?.id ?? null,
      link:
        (origin &&
          buildSetPasswordLink(
            origin,
            props?.hashed_token,
            props?.verification_type ?? "invite",
          )) ||
        props?.action_link ||
        null,
    };
  }
  // The person may already exist (e.g. an earlier invite attempt). A magic link
  // still lets them sign in and set a password.
  const magic = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  if (!magic.error && magic.data) {
    const props = magic.data.properties;
    return {
      userId: magic.data.user?.id ?? null,
      link:
        (origin &&
          buildSetPasswordLink(
            origin,
            props?.hashed_token,
            props?.verification_type ?? "magiclink",
          )) ||
        props?.action_link ||
        null,
    };
  }
  return { userId: null, link: null };
}

/** Keeps the staff directory in sync so invites + users show up in the list. */
async function upsertDirectory(
  admin: ReturnType<typeof createAdminClient>,
  restaurantId: string,
  businessId: string | null,
  values: {
    full_name: string;
    email: string;
    role: string;
    status: string;
    user_id?: string | null;
    payout_method?: string | null;
    payout_account_number?: string | null;
    payout_account_name?: string | null;
    payout_provider?: string | null;
    payout_currency?: string | null;
  },
) {
  let lookup = admin
    .from("staff_directory")
    .select("id")
    .eq("restaurant_id", restaurantId)
    .eq("email", values.email);
  lookup = businessId
    ? lookup.eq("business_id", businessId)
    : lookup.is("business_id", null);
  const { data: existing } = await lookup.maybeSingle();
  if (existing?.id) {
    await admin.from("staff_directory").update(values).eq("id", existing.id);
  } else {
    await admin
      .from("staff_directory")
      .insert({ restaurant_id: restaurantId, business_id: businessId, ...values });
  }
}

/** Sends a real Supabase invitation email and records the pending membership. */
export async function inviteStaffUser(input: StaffInput): Promise<UserActionResult> {
  try {
    const fullName = input.fullName.trim();
    const email = input.email.trim().toLowerCase();
    if (!input.restaurantId) return { error: "Restaurant not loaded yet." };
    if (!fullName) return { error: "Please enter the user's full name." };
    if (!email) return { error: "Please enter an email address." };

    const guard = await requireMember(input.restaurantId);
    if (guard.error) return { error: guard.error };

    const assignmentError = assertAssignment(input.role, input.businessId);
    if (assignmentError) return { error: assignmentError };

    const admin = createAdminClient();
    const { origin, redirectTo } = await authUrlContext();
    const metadata = {
      full_name: fullName,
      role: input.role,
      restaurant_id: input.restaurantId,
    };

    let userId: string | null = null;
    // Only set when we could NOT email the invite, so the admin can share it.
    let inviteLink: string | null = null;
    let emailError: string | null = null;

    if (isEmailConfigured()) {
      // Deliver the invitation through the configured SMTP provider so it is not
      // subject to Supabase's rate-limited built-in mailer. We generate the
      // action link ourselves and email it.
      const generated = await generateFallbackInviteLink(
        admin,
        email,
        metadata,
        origin,
      );
      userId = generated.userId;
      inviteLink = generated.link;
      if (inviteLink) {
        try {
          const restaurantName = await fetchRestaurantName(admin, input.restaurantId);
          await sendEmail({
            to: email,
            ...inviteEmail({
              recipientName: fullName,
              restaurantName,
              role: input.role,
              link: inviteLink,
            }),
          });
          inviteLink = null; // Delivered — nothing to share manually.
        } catch (mailErr) {
          emailError =
            mailErr instanceof Error ? mailErr.message : String(mailErr);
        }
      } else {
        emailError = "Could not generate an invitation link.";
      }
    } else {
      // No SMTP configured: fall back to Supabase's own invite mailer.
      const invite = await admin.auth.admin.inviteUserByEmail(email, {
        data: metadata,
        redirectTo,
      });
      userId = invite.data?.user?.id ?? null;
      // When Supabase cannot deliver the invite email — usually because the
      // project has no custom SMTP provider, or it is rate-limited — still create
      // the account and return a shareable link so onboarding is never blocked.
      if (invite.error && !userId) {
        const fallback = await generateFallbackInviteLink(
          admin,
          email,
          metadata,
          origin,
        );
        userId = fallback.userId;
        inviteLink = fallback.link;
      }
      if (invite.error) emailError = invite.error.message;
    }

    if (userId) {
      await admin
        .from("profiles")
        .upsert({ id: userId, full_name: fullName, email });
      await admin.from("restaurant_members").upsert(
        {
          restaurant_id: input.restaurantId,
          user_id: userId,
          role: input.role,
          business_id: isCrossBusinessRole(input.role) ? null : input.businessId ?? null,
        },
        { onConflict: "restaurant_id,user_id" },
      );
    }

    await upsertDirectory(admin, input.restaurantId, input.businessId, {
      full_name: fullName,
      email,
      role: input.role,
      status: "invited",
      user_id: userId,
      ...payoutFields(input),
    });

    // Could not email the invite — hand the admin a copyable link instead.
    if (inviteLink) return { error: null, inviteLink };
    if (emailError) {
      return {
        error: `Saved to the team directory, but the invite email failed: ${emailError}`,
      };
    }
    return { error: null, inviteLink: null };
  } catch (err) {
    return {
      error: `Could not send the invitation: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/** Creates a ready-to-use account immediately (password set by the admin). */
export async function addStaffUser(
  input: StaffInput & { password: string },
): Promise<UserActionResult> {
  try {
    const fullName = input.fullName.trim();
    const email = input.email.trim().toLowerCase();
    if (!input.restaurantId) return { error: "Restaurant not loaded yet." };
    if (!fullName) return { error: "Please enter the user's full name." };
    if (!email) return { error: "Please enter an email address." };
    if (input.password.trim().length < 6) {
      return { error: "Password must be at least 6 characters." };
    }

    const guard = await requireMember(input.restaurantId);
    if (guard.error) return { error: guard.error };

    const assignmentError = assertAssignment(input.role, input.businessId);
    if (assignmentError) return { error: assignmentError };

    const admin = createAdminClient();
    const created = await admin.auth.admin.createUser({
      email,
      password: input.password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        role: input.role,
        restaurant_id: input.restaurantId,
      },
    });
    if (created.error || !created.data.user) {
      return { error: created.error?.message ?? "Could not create the user." };
    }

    const userId = created.data.user.id;
    await admin.from("profiles").upsert({ id: userId, full_name: fullName, email });
    await admin.from("restaurant_members").upsert(
      {
        restaurant_id: input.restaurantId,
        user_id: userId,
        role: input.role,
        business_id: isCrossBusinessRole(input.role) ? null : input.businessId ?? null,
      },
      { onConflict: "restaurant_id,user_id" },
    );
    await upsertDirectory(admin, input.restaurantId, input.businessId, {
      full_name: fullName,
      email,
      role: input.role,
      status: "active",
      user_id: userId,
      ...payoutFields(input),
    });

    return { error: null };
  } catch (err) {
    return {
      error: `Could not create the user: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Updates a member's role and the single business they may access. Cross-
 * business roles (Owner/Admin) are stored with a null business so they keep
 * access to every unit.
 */
export async function setStaffAccess(input: {
  restaurantId: string;
  userId: string;
  role: string;
  businessId: string | null;
}): Promise<UserActionResult> {
  if (!input.restaurantId) return { error: "Restaurant not loaded yet." };
  if (!input.userId) {
    return { error: "This team member is not linked to an account yet." };
  }
  const assignmentError = assertAssignment(input.role, input.businessId);
  if (assignmentError) return { error: assignmentError };
  const guard = await requireMember(input.restaurantId);
  if (guard.error) return { error: guard.error };

  const admin = createAdminClient();
  const { error } = await admin
    .from("restaurant_members")
    .update({
      role: input.role,
      business_id: isCrossBusinessRole(input.role) ? null : input.businessId,
    })
    .eq("restaurant_id", input.restaurantId)
    .eq("user_id", input.userId);
  if (error) return { error: error.message };
  return { error: null };
}

/**
 * Permanently removes a team member from the system. The Supabase auth account
 * is deleted first so the person can no longer sign in and every linked row is
 * cascaded away (profiles, restaurant_members), then the directory entry is
 * removed. Deleting the auth account also frees the email address, so the same
 * email can be invited again later.
 */
export async function deleteStaffUser(input: {
  restaurantId: string;
  staffId: string;
}): Promise<UserActionResult> {
  try {
    if (!input.restaurantId) return { error: "Restaurant not loaded yet." };
    if (!input.staffId) return { error: "No user selected." };

    const guard = await requireMember(input.restaurantId);
    if (guard.error) return { error: guard.error };

    const admin = createAdminClient();
    const { data, error: fetchError } = await admin
      .from("staff_directory")
      .select("id, user_id")
      .eq("id", input.staffId)
      .eq("restaurant_id", input.restaurantId)
      .maybeSingle();
    if (fetchError) return { error: fetchError.message };
    const staff = data as { id: string; user_id: string | null } | null;
    if (!staff) return { error: "That user could not be found." };

    // Never let an administrator delete their own account (prevents lock-out).
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user && staff.user_id && staff.user_id === user.id) {
      return { error: "You cannot delete your own account." };
    }

    if (staff.user_id) {
      // Deleting the auth account cascades to profiles + restaurant_members and
      // frees the email for reuse. A missing account is treated as already gone.
      const { error: authError } = await admin.auth.admin.deleteUser(staff.user_id);
      if (authError && !/not\s*found/i.test(authError.message)) {
        return { error: `Could not delete the account: ${authError.message}` };
      }
    }

    const { error: dirError } = await admin
      .from("staff_directory")
      .delete()
      .eq("id", staff.id)
      .eq("restaurant_id", input.restaurantId);
    if (dirError) return { error: dirError.message };

    return { error: null };
  } catch (err) {
    return {
      error: `Could not delete the user: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
