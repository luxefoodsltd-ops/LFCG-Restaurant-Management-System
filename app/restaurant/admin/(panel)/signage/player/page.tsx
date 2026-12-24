"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Play, Monitor, Wifi, WifiOff } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { cn } from "@/lib/utils";

type DeviceRow = {
  id: string;
  name: string;
  location: string | null;
  orientation: string | null;
  is_online: boolean;
};

type ContentRow = {
  id: string;
  name: string;
  media_type: string | null;
  url: string | null;
  duration_seconds: number | null;
};

export default function PlayerPage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const router = useRouter();

  const { rows: devices } = useSupabaseTable<DeviceRow>("signage_devices", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "created_at" },
  });
  const { rows: content } = useSupabaseTable<ContentRow>("signage_content", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "created_at", ascending: false },
  });

  const [deviceId, setDeviceId] = useState("");
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!deviceId && devices.length) setDeviceId(devices[0].id);
  }, [deviceId, devices]);

  const slides = useMemo(
    () => content.filter((item) => item.url || item.name),
    [content],
  );

  useEffect(() => {
    if (slides.length < 2) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, 4000);
    return () => clearInterval(timer);
  }, [slides.length]);

  useEffect(() => {
    if (index >= slides.length) setIndex(0);
  }, [index, slides.length]);

  const device = devices.find((item) => item.id === deviceId) ?? null;
  const current = slides[index] ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Player"
        description="Full-screen preview of what plays on a signage screen."
        actions={
          <>
            <Badge tone={device?.is_online ? "success" : "neutral"}>
              <span className="flex items-center gap-1">
                {device?.is_online ? (
                  <Wifi className="h-3 w-3" />
                ) : (
                  <WifiOff className="h-3 w-3" />
                )}
                {device?.is_online ? "Streaming" : "Idle"}
              </span>
            </Badge>
            <Select
              value={deviceId}
              onChange={(event) => setDeviceId(event.target.value)}
              className="sm:w-56"
            >
              <option value="">Choose device…</option>
              {devices.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.location ? ` · ${item.location}` : ""}
                </option>
              ))}
            </Select>
          </>
        }
      />

      {slides.length === 0 ? (
        <EmptyState
          title="No content to play"
          description="Upload signage content, then add it to a playlist for this screen."
          icon={<Monitor className="h-6 w-6" />}
          action={
            <Button
              variant="outline"
              onClick={() => router.push("/restaurant/admin/signage/content")}
            >
              <Play className="h-4 w-4" />
              Add content
            </Button>
          }
        />
      ) : (
        <>
          <div className="relative overflow-hidden rounded-3xl border border-border bg-slate-950 shadow-sm">
            <div className="flex aspect-video w-full flex-col justify-between p-8 sm:p-12">
              <div className="flex items-center justify-between text-white/70">
                <span className="text-xs font-medium uppercase tracking-[0.3em]">
                  {device?.name ?? restaurant?.name ?? "Signage"}
                </span>
                <span className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs">
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      device?.is_online ? "animate-pulse bg-emerald-400" : "bg-white/40",
                    )}
                  />
                  {device?.is_online ? "Now playing" : "Idle"}
                </span>
              </div>

              <div
                key={current?.id ?? index}
                className="flex flex-1 flex-col items-center justify-center text-center"
              >
                {current?.media_type === "video" ? (
                  <span className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-white/10 text-white">
                    <Play className="h-8 w-8" />
                  </span>
                ) : current?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={current.url}
                    alt={current.name}
                    className="mb-6 max-h-56 rounded-2xl object-contain"
                  />
                ) : (
                  <span className="mb-6 h-1.5 w-24 rounded-full bg-white/40" />
                )}
                <h2 className="text-3xl font-semibold text-white sm:text-5xl">
                  {current?.name}
                </h2>
                {current?.duration_seconds ? (
                  <p className="mt-3 text-sm text-white/60 sm:text-base">
                    {current.duration_seconds}s
                  </p>
                ) : null}
              </div>

              <div className="flex items-center justify-between">
                <div className="flex gap-2">
                  {slides.map((slide, i) => (
                    <button
                      key={slide.id}
                      type="button"
                      aria-label={`Show ${slide.name}`}
                      onClick={() => setIndex(i)}
                      className={cn(
                        "h-1.5 rounded-full transition-all",
                        i === index ? "w-8 bg-white" : "w-3 bg-white/30",
                      )}
                    />
                  ))}
                </div>
                <span className="flex items-center gap-2 text-xs text-white/50">
                  <Play className="h-3.5 w-3.5" />
                  Auto-play · 4s
                </span>
              </div>
            </div>
          </div>

          <p className="text-xs text-muted">
            This is a preview only. Connecting a device will begin live playback of
            the assigned playlist.
          </p>
        </>
      )}
    </div>
  );
}
