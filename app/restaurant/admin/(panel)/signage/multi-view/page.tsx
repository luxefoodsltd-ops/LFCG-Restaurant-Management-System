"use client";

import { useMemo } from "react";
import { Monitor, Wifi, WifiOff } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/providers/toast-provider";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { formatDateTime } from "@/lib/format";
import { isSignageDeviceOnline } from "@/lib/signage";

type DeviceRow = {
  id: string;
  name: string;
  location: string | null;
  orientation: string | null;
  is_online: boolean;
  last_seen_at: string | null;
};

export default function MultiViewPage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();

  const { rows, refresh } = useSupabaseTable<DeviceRow>("signage_devices", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "created_at" },
  });

  const tiles = useMemo(
    () =>
      rows.map((row) => ({
        id: row.id,
        name: row.name,
        location: row.location ?? "",
        online: isSignageDeviceOnline(row.is_online, row.last_seen_at),
        lastSeen: row.last_seen_at ?? "",
      })),
    [rows],
  );

  const onlineCount = tiles.filter((tile) => tile.online).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Multi-view"
        description="Live overview of what each screen is currently playing."
        actions={
          <Badge tone={onlineCount > 0 ? "success" : "neutral"}>
            {onlineCount} of {tiles.length} online
          </Badge>
        }
      />

      {tiles.length === 0 ? (
        <EmptyState
          title="No devices paired"
          description="Pair a screen to monitor its live status here."
          icon={<Monitor className="h-6 w-6" />}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tiles.map((tile) => (
            <Card
              key={tile.id}
              className="cursor-pointer overflow-hidden"
              onClick={() => {
                void refresh();
                toast(`Refreshed ${tile.name}.`, "info");
              }}
            >
              <CardHeader>
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-primary-light p-1.5 text-primary">
                    <Monitor className="h-4 w-4" />
                  </span>
                  <div>
                    <CardTitle>{tile.name}</CardTitle>
                    <p className="text-xs text-muted">{tile.location || "—"}</p>
                  </div>
                </div>
                <Badge tone={tile.online ? "success" : "danger"}>
                  <span className="flex items-center gap-1">
                    {tile.online ? (
                      <Wifi className="h-3 w-3" />
                    ) : (
                      <WifiOff className="h-3 w-3" />
                    )}
                    {tile.online ? "Online" : "Offline"}
                  </span>
                </Badge>
              </CardHeader>
              <CardBody>
                <div
                  className="relative flex aspect-video items-center justify-center rounded-xl border border-border"
                  style={{
                    background: tile.online
                      ? "linear-gradient(135deg, #16a34a22, #f8fafc)"
                      : "#f1f5f9",
                  }}
                >
                  <div className="px-6 text-center">
                    <span
                      className="mx-auto mb-3 block h-1.5 w-12 rounded-full"
                      style={{ backgroundColor: tile.online ? "#16a34a" : "#94a3b8" }}
                    />
                    <p className="text-sm font-medium text-foreground">
                      {tile.online ? "Streaming playlist" : "Connection lost"}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      Last seen {tile.lastSeen ? formatDateTime(tile.lastSeen) : "never"}
                    </p>
                  </div>
                  {tile.online ? (
                    <span className="absolute right-3 top-3 h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                  ) : null}
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
