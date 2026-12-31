"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { authUrlContext, buildSetPasswordLink } from "@/lib/auth-links";
import { isEmailConfigured, passwordResetEmail, sendEmail } from "@/lib/email";

export type PasswordResetResult = { error: string | null };

/**
 * Emails a password-reset link to a signed-out user. The link is delivered
 * through our configured provider (SMTP/Resend) and verified on the
 * set-password page with `verifyOtp` — the same reliable mechanism used for
 * invitations — instead of Supabase's rate-limited built-in mailer.
 *
 * To avoid revealing whether an address is registered, unknown addresses resolve
 * the same as a successful send.
 */
export async function sendPasswordReset(
  email: string,
): Promise<PasswordResetResult> {
  const target = email.trim().toLowerCase();
  if (!target) return { error: "Please enter your email address." };

  if (!isEmailConfigured()) {
    return {
      error:
        "Email delivery isn't set up yet. Please ask an administrator to enable it.",
    };
  }

  try {
    const admin = createAdminClient();
    const { origin } = await authUrlContext();

    const recovery = await admin.auth.admin.generateLink({
      type: "recovery",
      email: target,
    });
    // Unknown user (or generation failed): report success so we never reveal
    // whether an address is registered.
    if (recovery.error || !recovery.data) return { error: null };

    const props = recovery.data.properties;
    const link =
      (origin &&
        buildSetPasswordLink(
          origin,
          props?.hashed_token,
          props?.verification_type ?? "recovery",
        )) ||
      props?.action_link ||
      null;
    if (!link) return { error: null };

    await sendEmail({ to: target, ...passwordResetEmail({ link }) });
    return { error: null };
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : "Could not send the reset email.",
    };
  }
}
