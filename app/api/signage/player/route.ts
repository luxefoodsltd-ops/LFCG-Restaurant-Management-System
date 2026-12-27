import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { SignagePlayerConfig, SignageSlide } from "@/lib/signage";

// Always hit the database — the player reports live status on every call.
export const dynamic = "force-dynamic";

type DeviceRow = {
  id: string;
  name: string;
  location: string | null;
  orientation: string | null;
  playlist_id: string | null;
};

type ItemRow = { content_id: string | null; sort_order: number | null };

type ContentRow = {
  id: string;
  name: string;
  media_type: string | null;
  url: string | null;
  duration_seconds: number | null;
};

/** Codes are alphanumeric; strip anything else so LIKE wildcards can't leak. */
function sanitizeCode(raw: string | null): string {
  return (raw ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 12);
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Resolves a pairing code to the screen config, and marks the device online. */
export async function GET(request: Request) {
  const code = sanitizeCode(new URL(request.url).searchParams.get("code"));
  if (!code) {
    return NextResponse.json({ error: "Missing pairing code." }, { status: 400 });
  }

  try {
    const admin = createAdminClient();

    const { data, error } = await admin
      .from("signage_devices")
      .select("id, name, location, orientation, playlist_id")
      .ilike("pairing_code", code)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    const device = data as DeviceRow | null;
    if (!device) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    await admin
      .from("signage_devices")
      .update({ is_online: true, last_seen_at: new Date().toISOString() })
      .eq("id", device.id);

    let slides: SignageSlide[] = [];
    if (device.playlist_id) {
      const { data: itemData } = await admin
        .from("signage_playlist_items")
        .select("content_id, sort_order")
        .eq("playlist_id", device.playlist_id)
        .order("sort_order", { ascending: true });

      const items = (itemData ?? []) as ItemRow[];
      const contentIds = items
        .map((item) => item.content_id)
        .filter((id): id is string => Boolean(id));

      if (contentIds.length) {
        const { data: contentData } = await admin
          .from("signage_content")
          .select("id, name, media_type, url, duration_seconds")
          .in("id", contentIds);
        const byId = new Map(
          ((contentData ?? []) as ContentRow[]).map((row) => [row.id, row]),
        );

        slides = items
          .map((item) => {
            const content = item.content_id ? byId.get(item.content_id) : undefined;
            if (!content) return null;
            const duration = Number(content.duration_seconds);
            return {
              id: content.id,
              name: content.name,
              mediaType: content.media_type === "video" ? "video" : "image",
              url: content.url,
              durationSeconds: duration > 0 ? duration : 10,
            } satisfies SignageSlide;
          })
          .filter((slide): slide is SignageSlide => slide !== null);
      }
    }

    const config: SignagePlayerConfig = {
      device: {
        id: device.id,
        name: device.name,
        location: device.location,
        orientation: device.orientation === "portrait" ? "portrait" : "landscape",
      },
      slides,
    };

    return NextResponse.json(config, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return NextResponse.json({ error: errorMessage(err) }, { status: 500 });
  }
}

/** Lightweight heartbeat (and graceful "offline" signal on page unload). */
export async function POST(request: Request) {
  let body: { code?: string; offline?: boolean } = {};
  try {
    body = JSON.parse((await request.text()) || "{}");
  } catch {
    body = {};
  }

  const code = sanitizeCode(body.code ?? null);
  if (!code) {
    return NextResponse.json({ error: "Missing pairing code." }, { status: 400 });
  }

  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from("signage_devices")
      .select("id")
      .ilike("pairing_code", code)
      .maybeSingle();

    const device = data as { id: string } | null;
    if (device) {
      await admin
        .from("signage_devices")
        .update({
          is_online: !body.offline,
          last_seen_at: new Date().toISOString(),
        })
        .eq("id", device.id);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ ok: false, error: errorMessage(err) }, { status: 500 });
  }
}
