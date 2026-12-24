"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Download, ImageOff, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Restaurant = { id: string; name: string; slug: string };

type MenuImage = {
  id: string;
  title: string;
  image_url: string;
  sort_order: number;
};

function downloadHref(image: MenuImage) {
  const separator = image.image_url.includes("?") ? "&" : "?";
  const filename = `${image.title.replace(/[^a-zA-Z0-9-_ ]+/g, "_")}.jpg`;
  return `${image.image_url}${separator}download=${encodeURIComponent(filename)}`;
}

export default function MenuDownloadPage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? "";

  const supabase = useMemo(() => createClient(), []);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [images, setImages] = useState<MenuImage[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: restaurantRow, error: restaurantError } = await supabase
      .from("restaurants")
      .select("id, name, slug")
      .eq("slug", slug)
      .eq("is_active", true)
      .maybeSingle();

    if (restaurantError || !restaurantRow) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    const rid = (restaurantRow as { id: string }).id;
    setRestaurant(restaurantRow as unknown as Restaurant);

    const { data: imageRows } = await supabase
      .from("menu_images")
      .select("id, title, image_url, sort_order")
      .eq("restaurant_id", rid)
      .eq("is_active", true)
      .order("sort_order");

    setImages((imageRows ?? []) as unknown as MenuImage[]);
    setLoading(false);
  }, [supabase, slug]);

  useEffect(() => {
    void load();
  }, [load]);

  function downloadAll() {
    images.forEach((image, index) => {
      window.setTimeout(() => {
        const link = document.createElement("a");
        link.href = downloadHref(image);
        link.rel = "noopener";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }, index * 400);
    });
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#fdf8ef]">
        <Loader2 className="h-6 w-6 animate-spin text-amber-600" />
      </div>
    );
  }

  if (notFound || !restaurant) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 bg-[#fdf8ef] px-6 text-center">
        <p className="text-lg font-semibold text-stone-900">Restaurant not found</p>
        <p className="text-sm text-stone-500">
          This menu link is no longer available. Please ask a member of staff for
          help.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#fdf8ef] text-stone-800">
      <header className="sticky top-0 z-20 border-b border-amber-100 bg-[#fdf8ef]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <Link
            href={`/order/${slug}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-white px-3 py-2 text-xs font-semibold text-amber-700 shadow-sm transition-colors hover:bg-amber-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to ordering
          </Link>
          {images.length > 1 ? (
            <button
              type="button"
              onClick={downloadAll}
              className="inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-amber-600"
            >
              <Download className="h-3.5 w-3.5" />
              Download all
            </button>
          ) : null}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6">
        <div className="mb-6 space-y-1">
          <h1 className="text-2xl font-bold text-stone-900">Download our Menu</h1>
          <p className="text-sm text-stone-500">
            {restaurant.name} · tap download under any sheet to save it to your
            device.
          </p>
        </div>

        {images.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-3xl border border-dashed border-amber-200 bg-white/60 px-4 py-16 text-center">
            <ImageOff className="h-6 w-6 text-amber-400" />
            <p className="text-sm font-medium text-stone-700">
              No menu sheets available yet
            </p>
            <p className="max-w-sm text-xs text-stone-500">
              Please check back soon, or ask a member of staff for a printed menu.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {images.map((image) => (
              <div
                key={image.id}
                className="flex flex-col overflow-hidden rounded-3xl border border-amber-100 bg-white shadow-sm"
              >
                <div className="aspect-[3/4] w-full bg-amber-50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={image.image_url}
                    alt={image.title}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="space-y-3 p-4">
                  <p className="truncate text-sm font-semibold text-stone-900">
                    {image.title}
                  </p>
                  <a
                    href={downloadHref(image)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-amber-500 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-amber-600"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
