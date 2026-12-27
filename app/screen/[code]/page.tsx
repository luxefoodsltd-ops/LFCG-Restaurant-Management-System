"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { Loader2, MonitorX } from "lucide-react";
import type { SignagePlayerConfig } from "@/lib/signage";

type Status = "loading" | "ready" | "invalid" | "error";

const HEARTBEAT_MS = 20_000;
const REFRESH_MS = 60_000;

/**
 * Public, login-free screen player. A physical screen opens
 * /screen/<pairing-code>; this page resolves the code, plays the assigned
 * playlist on a loop, and reports a heartbeat so the panel shows it online.
 */
export default function ScreenPlayerPage() {
  const params = useParams<{ code: string | string[] }>();
  const code = useMemo(() => {
    const value = params?.code;
    return (Array.isArray(value) ? value[0] : value) ?? "";
  }, [params]);

  const [status, setStatus] = useState<Status>("loading");
  const [config, setConfig] = useState<SignagePlayerConfig | null>(null);
  const [index, setIndex] = useState(0);
  const configRef = useRef<SignagePlayerConfig | null>(null);
  configRef.current = config;

  const load = useCallback(async () => {
    if (!code) {
      setStatus("invalid");
      return;
    }
    try {
      const response = await fetch(
        `/api/signage/player?code=${encodeURIComponent(code)}`,
        { cache: "no-store" },
      );
      if (response.status === 404) {
        setStatus("invalid");
        return;
      }
      if (!response.ok) {
        throw new Error(`Request failed (${response.status})`);
      }
      const next = (await response.json()) as SignagePlayerConfig;
      setConfig(next);
      setStatus("ready");
    } catch {
      // Keep showing the last good config if we already had one.
      setStatus((prev) => (prev === "ready" ? prev : "error"));
    }
  }, [code]);

  const heartbeat = useCallback(() => {
    if (!code || !configRef.current) return;
    void fetch("/api/signage/player", {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    }).catch(() => {});
  }, [code]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (status !== "ready") return;
    const id = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(id);
  }, [status, load]);

  useEffect(() => {
    if (status !== "ready") return;
    heartbeat();
    const id = setInterval(heartbeat, HEARTBEAT_MS);
    return () => clearInterval(id);
  }, [status, heartbeat]);

  // Mark the screen offline the moment the page is closed.
  useEffect(() => {
    const goOffline = () => {
      if (!code) return;
      const payload = JSON.stringify({ code, offline: true });
      if (typeof navigator !== "undefined" && navigator.sendBeacon) {
        navigator.sendBeacon(
          "/api/signage/player",
          new Blob([payload], { type: "application/json" }),
        );
      }
    };
    window.addEventListener("pagehide", goOffline);
    return () => window.removeEventListener("pagehide", goOffline);
  }, [code]);

  const slides = config?.slides ?? [];

  useEffect(() => {
    if (status !== "ready" || slides.length < 2) return;
    const current = slides[index % slides.length];
    const delay = Math.max(2, current?.durationSeconds ?? 10) * 1000;
    const timer = setTimeout(
      () => setIndex((prev) => (prev + 1) % slides.length),
      delay,
    );
    return () => clearTimeout(timer);
  }, [status, slides, index]);

  const portrait = config?.device.orientation === "portrait";
  const current = slides.length ? slides[index % slides.length] : null;

  return (
    <div className="fixed inset-0 flex flex-col bg-black text-white">
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-8 py-5 text-xs uppercase tracking-[0.3em] text-white/50">
        <span>{config?.device.name ?? "Signage"}</span>
        <span className="flex items-center gap-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
          Live
        </span>
      </div>

      <div className="flex flex-1 items-center justify-center overflow-hidden p-8 sm:p-14">
        {status === "loading" ? (
          <Loader2 className="h-10 w-10 animate-spin text-white/60" />
        ) : status === "invalid" || status === "error" ? (
          <div className="max-w-md text-center">
            <MonitorX className="mx-auto mb-5 h-14 w-14 text-white/40" />
            <h1 className="text-2xl font-semibold">
              {status === "invalid"
                ? "Screen not paired"
                : "Can't reach the server"}
            </h1>
            <p className="mt-3 text-sm text-white/60">
              {status === "invalid"
                ? `The pairing code "${code}" was not recognised. Ask an administrator to check the device in the Digital Signage panel.`
                : "This screen will keep retrying automatically. Check the network connection."}
            </p>
            <p className="mt-6 font-mono text-xs text-white/40">?code={code}</p>
          </div>
        ) : slides.length === 0 ? (
          <div className="max-w-md text-center">
            <h1 className="text-2xl font-semibold">Paired and ready</h1>
            <p className="mt-3 text-sm text-white/60">
              No playlist content has been assigned to this screen yet. Assign a
              playlist in the Digital Signage panel and it will appear here.
            </p>
          </div>
        ) : (
          <div
            key={current?.id ?? index}
            className={
              portrait
                ? "flex h-full max-h-[90vh] w-auto flex-col items-center justify-center"
                : "flex w-full max-w-[92vw] flex-col items-center justify-center"
            }
          >
            {current?.mediaType === "video" && current.url ? (
              <video
                key={current.id}
                src={current.url}
                autoPlay
                muted
                loop
                playsInline
                className={
                  portrait
                    ? "max-h-[80vh] w-auto rounded-2xl object-contain"
                    : "max-h-[74vh] w-full rounded-2xl object-contain"
                }
              />
            ) : current?.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={current.url}
                alt={current.name}
                className={
                  portrait
                    ? "max-h-[80vh] w-auto rounded-2xl object-contain"
                    : "max-h-[74vh] w-full rounded-2xl object-contain"
                }
              />
            ) : (
              <span className="h-1.5 w-40 rounded-full bg-white/30" />
            )}
            <h2 className="mt-8 max-w-4xl text-center text-3xl font-semibold sm:text-5xl">
              {current?.name}
            </h2>
          </div>
        )}
      </div>

      {slides.length > 1 ? (
        <div className="flex items-center justify-center gap-2 pb-7">
          {slides.map((slide, i) => (
            <span
              key={slide.id}
              className={
                i === index % slides.length
                  ? "h-1.5 w-8 rounded-full bg-white transition-all"
                  : "h-1.5 w-3 rounded-full bg-white/30 transition-all"
              }
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
