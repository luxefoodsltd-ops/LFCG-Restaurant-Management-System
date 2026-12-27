"use client";

import { useMemo, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import {
  Check,
  Copy,
  ExternalLink,
  Monitor,
  QrCode,
  Wifi,
  WifiOff,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { formatDateTime } from "@/lib/format";
import {
  isSignageDeviceOnline,
  makePairingCode,
  signagePlayerUrl,
} from "@/lib/signage";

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

type Device = {
  id: string;
  name: string;
  location: string;
  orientation: "Landscape" | "Portrait";
  status: "Online" | "Offline";
  lastSeen: string;
  pairingCode: string;
  playlistName: string;
};

const orientationOptions = ["Landscape", "Portrait"] as const;
const statusOptions = ["Online", "Offline"] as const;

export default function DevicesPage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();

  const { rows: deviceRows, insert, update, remove } = useSupabaseTable<DeviceRow>(
    "signage_devices",
    {
      restaurantId,
      businessId: activeBusinessId,
      orderBy: { column: "created_at" },
    },
  );

  const { rows: playlistRows } = useSupabaseTable<PlaylistRow>("signage_playlists", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "created_at" },
  });

  const { playlistOptions, nameToId, idToName } = useMemo(() => {
    const names: string[] = [];
    const byName = new Map<string, string>();
    const byId = new Map<string, string>();
    for (const playlist of playlistRows) {
      names.push(playlist.name);
      byName.set(playlist.name, playlist.id);
      byId.set(playlist.id, playlist.name);
    }
    return { playlistOptions: names, nameToId: byName, idToName: byId };
  }, [playlistRows]);

  const devices = useMemo<Device[]>(
    () =>
      deviceRows.map((row) => ({
        id: row.id,
        name: row.name,
        location: row.location ?? "",
        orientation: row.orientation === "portrait" ? "Portrait" : "Landscape",
        status: isSignageDeviceOnline(row.is_online, row.last_seen_at)
          ? "Online"
          : "Offline",
        lastSeen: row.last_seen_at ?? "",
        pairingCode: row.pairing_code ?? "",
        playlistName: row.playlist_id ? (idToName.get(row.playlist_id) ?? "") : "",
      })),
    [deviceRows, idToName],
  );

  const [pairingDevice, setPairingDevice] = useState<Device | null>(null);
  const [copied, setCopied] = useState(false);
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const pairUrl = pairingDevice
    ? signagePlayerUrl(origin, pairingDevice.pairingCode)
    : "";

  async function copyPairUrl() {
    try {
      await navigator.clipboard.writeText(pairUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast("Could not copy — select the link manually.", "danger");
    }
  }

  const columns: Column<Device>[] = [
    {
      key: "name",
      header: "Screen",
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-primary-light p-1.5 text-primary">
            <Monitor className="h-4 w-4" />
          </span>
          <span className="font-medium text-foreground">{row.name}</span>
        </div>
      ),
    },
    { key: "location", header: "Location", render: (row) => row.location || "—" },
    {
      key: "orientation",
      header: "Orientation",
      render: (row) => <Badge tone="neutral">{row.orientation}</Badge>,
    },
    {
      key: "playlistName",
      header: "Playlist",
      render: (row) =>
        row.playlistName ? (
          <Badge tone="primary">{row.playlistName}</Badge>
        ) : (
          <span className="text-xs text-muted">Not assigned</span>
        ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <Badge tone={row.status === "Online" ? "success" : "danger"}>
          <span className="flex items-center gap-1">
            {row.status === "Online" ? (
              <Wifi className="h-3 w-3" />
            ) : (
              <WifiOff className="h-3 w-3" />
            )}
            {row.status}
          </span>
        </Badge>
      ),
    },
    {
      key: "lastSeen",
      header: "Last seen",
      render: (row) => formatDateTime(row.lastSeen),
    },
    {
      key: "pairingCode",
      header: "Pairing",
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-mono text-sm font-semibold text-foreground">
            {row.pairingCode || "—"}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={!row.pairingCode}
            onClick={() => setPairingDevice(row)}
          >
            <QrCode className="h-4 w-4" />
            Pair
          </Button>
        </div>
      ),
    },
  ];

  const fields: CrudField<Device>[] = [
    { key: "name", label: "Screen name", span: 2, placeholder: "e.g. Lobby Screen" },
    {
      key: "location",
      label: "Location",
      span: 2,
      placeholder: "e.g. Ground Floor · Reception",
    },
    {
      key: "orientation",
      label: "Orientation",
      type: "select",
      options: [...orientationOptions],
    },
    {
      key: "playlistName",
      label: "Playlist",
      type: "select",
      options: playlistOptions,
      optional: true,
      hint: "Content this screen plays (create playlists under Playlists).",
    },
    {
      key: "status",
      label: "Status",
      type: "select",
      options: [...statusOptions],
      hint: "Screens report their own status automatically once paired.",
    },
    {
      key: "pairingCode",
      label: "Pairing code",
      span: 2,
      optional: true,
      placeholder: "Leave blank to generate",
      hint: "A unique 6-character code the screen uses to connect. Regenerate by editing this value.",
    },
    {
      key: "lastSeen",
      label: "Last seen",
      span: 2,
      placeholder: "2026-12-20T13:42:00",
      optional: true,
      hint: "ISO date-time (optional).",
    },
  ];

  function baseFields(payload: Record<string, unknown>) {
    const lastSeen = String(payload.lastSeen ?? "");
    const playlistName = String(payload.playlistName ?? "");
    return {
      name: String(payload.name ?? ""),
      location: String(payload.location ?? ""),
      orientation: payload.orientation === "Portrait" ? "portrait" : "landscape",
      is_online: payload.status === "Online",
      last_seen_at: lastSeen ? new Date(lastSeen).toISOString() : null,
      playlist_id: nameToId.get(playlistName) ?? null,
    };
  }

  function readCode(payload: Record<string, unknown>) {
    return String(payload.pairingCode ?? "")
      .trim()
      .toUpperCase();
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Screens"
        description="Add screens and pair them with a pairing code."
      />

      <CrudTable
        initialRows={[]}
        rows={devices}
        columns={columns}
        fields={fields}
        searchKeys={["name", "location", "pairingCode"]}
        searchPlaceholder="Search screens..."
        filter={{ key: "status", label: "All statuses", options: [...statusOptions] }}
        addLabel="Add screen"
        itemName="screen"
        idPrefix="DV"
        empty={
          <div className="py-4 text-center text-sm text-muted">
            No screens yet. Click “Add screen”, then open its pairing link on the
            device.
          </div>
        }
        onCreate={async (payload) => {
          const code = readCode(payload) || makePairingCode();
          const { error } = await insert({
            ...baseFields(payload),
            pairing_code: code,
            restaurant_id: restaurantId,
            business_id: activeBusinessId ?? null,
          });
          if (error) toast(error, "danger");
        }}
        onUpdate={async (row, payload) => {
          const code = readCode(payload);
          const { error } = await update(row.id, {
            ...baseFields(payload),
            ...(code ? { pairing_code: code } : {}),
          });
          if (error) toast(error, "danger");
        }}
        onDelete={async (row) => {
          const { error } = await remove(row.id);
          if (error) toast(error, "danger");
        }}
      />

      <Modal
        open={Boolean(pairingDevice)}
        onClose={() => setPairingDevice(null)}
        title={pairingDevice ? `Pair “${pairingDevice.name}”` : "Pair screen"}
        description="Open this link on the screen to start playing its playlist."
        footer={
          <Button variant="outline" onClick={() => setPairingDevice(null)}>
            Done
          </Button>
        }
      >
        {pairingDevice ? (
          <div className="space-y-5">
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-white p-4">
              <QRCodeCanvas value={pairUrl} size={188} level="M" marginSize={1} />
              <span className="font-mono text-2xl font-bold tracking-[0.35em] text-foreground">
                {pairingDevice.pairingCode}
              </span>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-foreground">Screen link</p>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-xl border border-border bg-background px-3 py-2 text-xs text-muted">
                  {pairUrl}
                </code>
                <Button variant="outline" size="sm" onClick={copyPairUrl}>
                  {copied ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  {copied ? "Copied" : "Copy"}
                </Button>
              </div>
            </div>

            <ol className="space-y-1.5 rounded-xl bg-background px-4 py-3 text-xs text-muted">
              <li>1. Open a browser on the screen or TV.</li>
              <li>2. Enter the link above (or scan the QR code).</li>
              <li>3. The screen shows “Paired and ready”, then plays its playlist.</li>
              <li>4. Its status turns Online here within a few seconds.</li>
            </ol>

            <a
              href={pairUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open the screen preview in a new tab
            </a>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
