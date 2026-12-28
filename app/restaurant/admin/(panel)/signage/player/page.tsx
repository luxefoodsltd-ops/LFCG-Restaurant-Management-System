"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { QRCodeCanvas } from "qrcode.react";
import { ExternalLink, Monitor, Play, QrCode, Wifi, WifiOff } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { isSignageDeviceOnline, signagePlayerUrl } from "@/lib/signage";
import { cn } from "@/lib/utils";

type DeviceRow = {
  id: string;
  name: string;
  location: string | null;
  orientation: string | null;
  is_online: boolean;
  last_seen_at: string | null;
  pairing_code: string | null;
  playlist_id: string | null;
};

type PlaylistRow = { id: string; name: string };

type ItemRow = {
  id: string;
  playlist_id: string;
  content_id: string | null;
  sort_order: number | null;
};

type ContentRow = {
  id: string;
  name: string;
  media_type: string | null;
  url: string | null;
  duration_seconds: number | null;
};

type Slide = {
  id: string;
  name: string;
  mediaType: "image" | "video";
  url: string | null;
  durationSeconds: number;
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
  const { rows: playlists } = useSupabaseTable<PlaylistRow>("signage_playlists", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "created_at" },
  });
  const { rows: items } = useSupabaseTable<ItemRow>("signage_playlist_items", {
    restaurantId,
    businessId: activeBusinessId,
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

  const contentById = useMemo(
    () => new Map(content.map((row) => [row.id, row])),
    [content],
  );
  const playlistName = useMemo(
    () => new Map(playlists.map((row) => [row.id, row.name])),
    [playlists],
  );

  const device = devices.find((item) => item.id === deviceId) ?? null;
  const online = device ? isSignageDeviceOnline(device.is_online, device.last_seen_at) : false;

  const slides = useMemo<Slide[]>(() => {
    if (!device?.playlist_id) return [];
    return items
      .filter((item) => item.playlist_id === device.playlist_id)
      .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      .map((item) => {
        const row = item.content_id ? contentById.get(item.content_id) : undefined;
        if (!row) return null;
        const duration = Number(row.duration_seconds);
        return {
          id: row.id,
          name: row.name,
          mediaType: row.media_type === "video" ? "video" : "image",
          url: row.url,
          durationSeconds: duration > 0 ? duration : 10,
        } satisfies Slide;
      })
      .filter((slide): slide is Slide => slide !== null);
  }, [device, items, contentById]);

  useEffect(() => {
    setIndex(0);
  }, [deviceId, slides.length]);

  useEffect(() => {
    if (slides.length < 2) return;
    const current = slides[index % slides.length];
    const timer = setTimeout(
      () => setIndex((prev) => (prev + 1) % slides.length),
      Math.max(2, current?.durationSeconds ?? 10) * 1000,
    );
    return () => clearTimeout(timer);
  }, [slides, index]);

  const current = slides.length ? slides[index % slides.length] : null;
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const pairUrl = device?.pairing_code
    ? signagePlayerUrl(origin, device.pairing_code)
    : "";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Player"
        description="Preview what plays on a screen and grab its pairing link."
        actions={
          <>
            <Badge tone={online ? "success" : "neutral"}>
              <span className="flex items-center gap-1">
                {online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                {online ? "Online" : "Offline"}
              </span>
            </Badge>
            <Select
              value={deviceId}
              onChange={(event) => setDeviceId(event.target.value)}
              className="sm:w-56"
            >
              <option value="">Choose screen…</option>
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

      {devices.length === 0 ? (
        <EmptyState
          title="No screens yet"
          description="Add a screen first, then pair it and assign a playlist."
          icon={<Monitor className="h-6 w-6" />}
          action={
            <Button onClick={() => router.push("/restaurant/admin/signage/devices")}>
              <Monitor className="h-4 w-4" />
              Add a screen
            </Button>
          }
        />
      ) : slides.length === 0 ? (
        <EmptyState
          title="No playlist assigned"
          description={
            device?.playlist_id
              ? "This playlist has no content items yet."
              : "Assign a playlist to this screen to preview its content."
          }
          icon={<Play className="h-6 w-6" />}
          action={
            <Button
              variant="outline"
              onClick={() =>
                router.push(
                  device?.playlist_id
                    ? "/restaurant/admin/signage/playlists"
                    : "/restaurant/admin/signage/devices",
                )
              }
            >
              {device?.playlist_id ? "Edit playlist" : "Assign playlist"}
            </Button>
          }
        />
      ) : (
        <div className="relative overflow-hidden rounded-3xl border border-border bg-slate-950 shadow-sm">
          <div
            className={cn(
              "flex w-full flex-col justify-between p-8 sm:p-12",
              device?.orientation === "portrait" ? "aspect-[9/16]" : "aspect-video",
            )}
          >
            <div className="flex items-center justify-between text-white/70">
              <span className="text-xs font-medium uppercase tracking-[0.3em]">
                {device?.name ?? restaurant?.name ?? "Signage"}
              </span>
              <span className="flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs">
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    online ? "animate-pulse bg-emerald-400" : "bg-white/40",
                  )}
                />
                {online ? "Now playing" : "Preview"}
              </span>
            </div>

            <div
              key={current?.id ?? index}
              className="flex flex-1 flex-col items-center justify-center text-center"
            >
              {current?.mediaType === "video" && current.url ? (
                <video
                  src={current.url}
                  autoPlay
                  muted
                  loop
                  playsInline
                  className="mb-6 max-h-56 rounded-2xl object-contain"
                />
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
              {current?.durationSeconds ? (
                <p className="mt-3 text-sm text-white/60 sm:text-base">
                  {current.durationSeconds}s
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
                      i === index % slides.length ? "w-8 bg-white" : "w-3 bg-white/30",
                    )}
                  />
                ))}
              </div>
              <span className="flex items-center gap-2 text-xs text-white/50">
                <Play className="h-3.5 w-3.5" />
                {playlistName.get(device?.playlist_id ?? "") ?? "Playlist"}
              </span>
            </div>
          </div>
        </div>
      )}

      {device?.pairing_code ? (
        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <span className="hidden rounded-xl border border-border bg-white p-2 sm:block">
              <QRCodeCanvas value={pairUrl} size={104} level="M" marginSize={1} />
            </span>
            <div>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <QrCode className="h-4 w-4" />
                Pairing code
                <span className="font-mono tracking-[0.3em]">
                  {device.pairing_code}
                </span>
              </p>
              <p className="mt-1 break-all text-xs text-muted">{pairUrl}</p>
              <p className="mt-1 text-xs text-muted">
                Open this link on the screen to start live playback.
              </p>
            </div>
          </div>
          <a href={pairUrl} target="_blank" rel="noreferrer">
            <Button variant="outline">
              <ExternalLink className="h-4 w-4" />
              Open screen
            </Button>
          </a>
        </div>
      ) : null}
    </div>
  );
}
