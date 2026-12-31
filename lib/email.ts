// Server-only transactional email sender.
//
// Invitations are delivered through this module so delivery does not depend on
// Supabase's rate-limited built-in mailer. Two options are supported — set
// EITHER one and every invitation is sent automatically:
//
//   1) Resend (simplest — one key):
//        RESEND_API_KEY  from https://resend.com/api-keys
//        EMAIL_FROM      e.g. "Luxe Foods <invites@luxefoodsltd.com>"
//                        (the domain must be verified in Resend; without a
//                        verified domain Resend only allows onboarding@resend.dev)
//
//   2) Any standard SMTP provider (Gmail, Zoho, Mailgun, SES, ...):
//        SMTP_HOST   e.g. smtp.gmail.com
//        SMTP_PORT   587 (STARTTLS) or 465 (SSL)
//        SMTP_USER   the SMTP username / login
//        SMTP_PASS   the SMTP password or app password
//        SMTP_SECURE optional "true"/"false"; defaults to true only on port 465
//        EMAIL_FROM  optional "Display Name <no-reply@domain>" sender override
//
// This module must never be imported into a client component — it reads the
// provider secret from the environment.

import nodemailer, { type Transporter } from "nodemailer";

function env(name: string): string | null {
  const value = process.env[name];
  return value && value.trim() ? value.trim() : null;
}

/** True once an email provider (Resend or SMTP) is configured. */
export function isEmailConfigured(): boolean {
  if (env("RESEND_API_KEY")) return true;
  return Boolean(env("SMTP_HOST") && env("SMTP_USER") && env("SMTP_PASS"));
}

const globalForEmail = globalThis as unknown as {
  __luxeMailer?: Transporter;
};

function transporter(): Transporter {
  if (globalForEmail.__luxeMailer) return globalForEmail.__luxeMailer;

  const host = env("SMTP_HOST");
  const user = env("SMTP_USER");
  const pass = env("SMTP_PASS");
  if (!host || !user || !pass) {
    throw new Error("SMTP is not configured.");
  }

  const port = Number(env("SMTP_PORT") ?? 587);
  const secure = env("SMTP_SECURE")
    ? env("SMTP_SECURE") === "true"
    : port === 465;

  const mailer = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });
  globalForEmail.__luxeMailer = mailer;
  return mailer;
}

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text: string;
};

/** Sends one email through Resend's HTTP API (no SMTP server needed). */
async function sendWithResend(input: SendEmailInput): Promise<void> {
  const apiKey = env("RESEND_API_KEY");
  if (!apiKey) throw new Error("RESEND_API_KEY is not configured.");
  const from = env("EMAIL_FROM") ?? "onboarding@resend.dev";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
    }),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `Email provider rejected the message (${response.status}): ${body || response.statusText}`,
    );
  }
}

/** Sends one transactional email. Throws on failure so callers can fall back. */
export async function sendEmail(input: SendEmailInput): Promise<void> {
  if (env("RESEND_API_KEY")) {
    await sendWithResend(input);
    return;
  }
  const from = env("EMAIL_FROM") ?? env("SMTP_USER") ?? "";
  await transporter().sendMail({
    from,
    to: input.to,
    subject: input.subject,
    html: input.html,
    text: input.text,
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Builds the invitation email that carries the set-password action link. */
export function inviteEmail(params: {
  recipientName: string;
  restaurantName: string;
  role: string;
  link: string;
}): { subject: string; html: string; text: string } {
  const name = escapeHtml(params.recipientName || "there");
  const restaurant = escapeHtml(params.restaurantName || "the team");
  const role = escapeHtml(params.role || "team member");
  const link = params.link;

  const subject = `You're invited to ${params.restaurantName || "the"} dashboard`;

  const text = [
    `Hi ${params.recipientName || "there"},`,
    "",
    `You've been invited to join ${params.restaurantName || "the team"} as ${params.role || "a team member"}.`,
    "",
    "Set your password to activate your account:",
    link,
    "",
    "If you weren't expecting this, you can ignore this email.",
  ].join("\n");

  const html = `<!doctype html>
<html>
  <body style="margin:0;background:#fdf8ef;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1917;">
    <div style="max-width:520px;margin:0 auto;padding:32px 20px;">
      <div style="background:#ffffff;border:1px solid #fde8c8;border-radius:20px;padding:32px;">
        <h1 style="margin:0 0 8px;font-size:20px;color:#b45309;">Set your password</h1>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">
          Hi ${name}, you've been invited to join <strong>${restaurant}</strong> as <strong>${role}</strong>.
          Click the button below to choose your password and activate your account.
        </p>
        <p style="margin:0 0 24px;">
          <a href="${link}" style="display:inline-block;background:#f59e0b;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:999px;">
            Set your password
          </a>
        </p>
        <p style="margin:0 0 8px;font-size:12px;color:#78716c;">
          Or paste this link into your browser:
        </p>
        <p style="margin:0;font-size:12px;word-break:break-all;color:#b45309;">${link}</p>
      </div>
      <p style="margin:16px 0 0;font-size:11px;color:#a8a29e;text-align:center;">
        If you weren't expecting this invitation, you can safely ignore this email.
      </p>
    </div>
  </body>
</html>`;

  return { subject, html, text };
}

/** Builds the password-reset email that carries the set-password action link. */
export function passwordResetEmail(params: { link: string }): {
  subject: string;
  html: string;
  text: string;
} {
  const link = params.link;

  const subject = "Reset your password";

  const text = [
    "Hi,",
    "",
    "We received a request to reset your password.",
    "Choose a new one using the link below:",
    link,
    "",
    "If you didn't request this, you can safely ignore this email — your password won't change.",
  ].join("\n");

  const html = `<!doctype html>
<html>
  <body style="margin:0;background:#fdf8ef;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1917;">
    <div style="max-width:520px;margin:0 auto;padding:32px 20px;">
      <div style="background:#ffffff;border:1px solid #fde8c8;border-radius:20px;padding:32px;">
        <h1 style="margin:0 0 8px;font-size:20px;color:#b45309;">Reset your password</h1>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">
          We received a request to reset the password for your Luxe Foods Limited account.
          Click the button below to choose a new one.
        </p>
        <p style="margin:0 0 24px;">
          <a href="${link}" style="display:inline-block;background:#f59e0b;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:999px;">
            Choose a new password
          </a>
        </p>
        <p style="margin:0 0 8px;font-size:12px;color:#78716c;">
          Or paste this link into your browser:
        </p>
        <p style="margin:0;font-size:12px;word-break:break-all;color:#b45309;">${link}</p>
      </div>
      <p style="margin:16px 0 0;font-size:11px;color:#a8a29e;text-align:center;">
        If you didn't request this, you can safely ignore this email — your password won't change.
      </p>
    </div>
  </body>
</html>`;

  return { subject, html, text };
}
