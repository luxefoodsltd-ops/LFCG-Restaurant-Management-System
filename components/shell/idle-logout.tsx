"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

/**
 * How long a signed-in user may be idle (no interaction, hidden, or closed)
 * before they are forced back to the sign-in screen.
 */
const IDLE_TIMEOUT_MS = 10 * 60 * 1000;
/** Show a countdown warning this long before the forced sign-out. */
const WARN_BEFORE_MS = 60 * 1000;
/** How often the idle state is re-evaluated while the tab is visible. */
const CHECK_INTERVAL_MS = 1000;

/** Shared key so the clock survives a closed tab and is reset on sign-in. */
export const ACTIVITY_STORAGE_KEY = "rms:last-activity";

const ACTIVITY_EVENTS = [
  "mousemove",
  "mousedown",
  "pointerdown",
  "keydown",
  "scroll",
  "wheel",
  "touchstart",
  "click",
] as const;

/** Record "now" as the latest activity so a closed tab is measured correctly. */
export function markActivityNow() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ACTIVITY_STORAGE_KEY, String(Date.now()));
  } catch {
    // Storage can be unavailable (private mode); the in-memory clock still works.
  }
}

function readStoredActivity(): number | null {
  try {
    const value = Number(window.localStorage.getItem(ACTIVITY_STORAGE_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/**
 * Enforces the "sign in again after 10 minutes idle" policy for the whole panel.
 * Covers an idle tab, a minimized/hidden tab, and a tab that was closed and
 * reopened (via a persisted activity timestamp).
 */
export function IdleLogout() {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const persistRef = useRef<number>(0);
  const warnRef = useRef(false);
  const signingOutRef = useRef(false);

  const forceSignOut = useCallback(async () => {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setSecondsLeft(0);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore sign-out errors — we still want to leave the panel.
    } finally {
      window.location.replace("/restaurant/admin/login");
    }
  }, []);

  const noteActivity = useCallback(() => {
    if (signingOutRef.current) return;
    const now = Date.now();
    lastActivityRef.current = now;
    // Persist at most once a second so mouse-move storms stay cheap.
    if (now - persistRef.current > 1000) {
      persistRef.current = now;
      markActivityNow();
    }
    if (warnRef.current) {
      warnRef.current = false;
      setSecondsLeft(null);
    }
  }, []);

  useEffect(() => {
    const stored = readStoredActivity();
    const now = Date.now();

    if (stored !== null && now - stored >= IDLE_TIMEOUT_MS) {
      // Reopened a tab that has been idle/closed for too long.
      void forceSignOut();
      return;
    }

    if (stored !== null) {
      lastActivityRef.current = stored;
      persistRef.current = stored;
    } else {
      lastActivityRef.current = now;
      persistRef.current = now;
      markActivityNow();
    }

    function evaluate() {
      if (signingOutRef.current) return;
      if (document.visibilityState !== "visible") return;
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed >= IDLE_TIMEOUT_MS) {
        void forceSignOut();
        return;
      }
      if (elapsed >= IDLE_TIMEOUT_MS - WARN_BEFORE_MS) {
        warnRef.current = true;
        setSecondsLeft(Math.max(0, Math.ceil((IDLE_TIMEOUT_MS - elapsed) / 1000)));
      } else if (warnRef.current) {
        warnRef.current = false;
        setSecondsLeft(null);
      }
    }

    function onVisibility() {
      if (document.visibilityState === "visible") evaluate();
    }

    function onStorage(event: StorageEvent) {
      if (event.key !== ACTIVITY_STORAGE_KEY) return;
      const value = Number(event.newValue);
      if (Number.isFinite(value) && value > lastActivityRef.current) {
        lastActivityRef.current = value;
        persistRef.current = value;
        if (warnRef.current) {
          warnRef.current = false;
          setSecondsLeft(null);
        }
      }
    }

    ACTIVITY_EVENTS.forEach((event) =>
      window.addEventListener(event, noteActivity, { passive: true }),
    );
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("storage", onStorage);
    const interval = window.setInterval(evaluate, CHECK_INTERVAL_MS);
    evaluate();

    return () => {
      ACTIVITY_EVENTS.forEach((event) =>
        window.removeEventListener(event, noteActivity),
      );
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("storage", onStorage);
      window.clearInterval(interval);
    };
  }, [forceSignOut, noteActivity]);

  if (secondsLeft === null) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="idle-logout-title"
        className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 text-center shadow-lg"
      >
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
          <Clock className="h-6 w-6" />
        </span>
        <h2
          id="idle-logout-title"
          className="mt-4 text-lg font-semibold text-foreground"
        >
          Still there?
        </h2>
        <p className="mt-1 text-sm text-muted">
          For your security you&rsquo;ll be signed out in{" "}
          <span className="font-semibold text-foreground">{secondsLeft}s</span>{" "}
          of inactivity and asked to sign in again.
        </p>
        <div className="mt-6 flex items-center justify-center gap-2">
          <Button onClick={noteActivity}>Stay signed in</Button>
          <Button variant="ghost" onClick={() => void forceSignOut()}>
            Sign out now
          </Button>
        </div>
      </div>
    </div>
  );
}
