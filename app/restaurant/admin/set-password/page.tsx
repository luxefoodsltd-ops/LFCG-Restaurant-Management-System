"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { markActivityNow } from "@/components/shell/idle-logout";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";

/**
 * Landing page for Supabase invitation and password-recovery links. The link
 * establishes a session (the tokens arrive in the URL) and the user chooses a
 * password, which also completes the invite so they can sign in normally.
 */
export default function SetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    // Invite links carry a one-time token_hash + type. Verifying it explicitly
    // establishes the session reliably (works with the cookie-based PKCE flow,
    // unlike Supabase's verify → redirect round-trip).
    async function establishSession() {
      const params = new URLSearchParams(window.location.search);
      const tokenHash = params.get("token_hash");
      const type = params.get("type");

      if (tokenHash && type) {
        const { error: verifyError } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: type as EmailOtpType,
        });
        // Drop the one-time token from the URL so a refresh doesn't retry it.
        window.history.replaceState({}, "", window.location.pathname);
        if (!active) return;
        if (verifyError) {
          setLinkError(
            `This invitation link could not be verified (${verifyError.message}). Ask an administrator to send a new one.`,
          );
          setReady(true);
          return;
        }
      }

      const { data } = await supabase.auth.getSession();
      if (!active) return;
      setHasSession(Boolean(data.session));
      setReady(true);
    }

    establishSession();

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (!active) return;
        setHasSession(Boolean(session));
        setReady(true);
      },
    );

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    markActivityNow();
    setDone(true);
    router.replace("/restaurant/admin/dashboard");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white">
            <Sparkles className="h-5 w-5" />
          </span>
          <span className="text-lg font-semibold text-foreground">
            Luxe Foods Limited
          </span>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
          <h1 className="text-lg font-semibold text-foreground">
            Set your password
          </h1>
          <p className="mt-1 text-sm text-muted">
            Choose a password to activate your account.
          </p>

          {!ready ? (
            <p className="mt-5 text-sm text-muted">Checking your invitation…</p>
          ) : !hasSession && !done ? (
            <div className="mt-5 space-y-4">
              <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-danger">
                {linkError ??
                  "This invitation link is invalid or has expired. Ask an administrator to send a new one."}
              </p>
              <Link
                href="/restaurant/admin/login"
                className="text-xs font-medium text-primary hover:underline"
              >
                Back to sign in
              </Link>
            </div>
          ) : (
            <form onSubmit={onSubmit} className="mt-5 space-y-4">
              <Field label="New password">
                <Input
                  type="password"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••"
                />
              </Field>
              <Field label="Confirm password">
                <Input
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  placeholder="••••••••"
                />
              </Field>

              {error ? (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-xs text-danger">
                  {error}
                </p>
              ) : null}

              <Button type="submit" className="w-full" disabled={loading || done}>
                {done
                  ? "Redirecting…"
                  : loading
                    ? "Saving…"
                    : "Save password & continue"}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
