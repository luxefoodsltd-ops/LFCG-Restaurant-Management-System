"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Image as ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { useToast } from "@/components/providers/toast-provider";
import { Field, Input, Textarea } from "@/components/ui/input";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useAppSetting } from "@/lib/hooks/use-app-setting";
import { createClient } from "@/lib/supabase/client";

type RestaurantSettings = {
  address1: string;
  address2: string;
  city: string;
  region: string;
  phone: string;
  email: string;
  description: string;
};

const DEFAULTS: RestaurantSettings = {
  address1: "12 Beach Road",
  address2: "Aberdeen Road",
  city: "Freetown",
  region: "Western Area Urban",
  phone: "+232 76 123 456",
  email: "bookings@luxefoodsltd.com",
  description:
    "Authentic Sierra Leonean cuisine in the heart of Freetown. Dine-in, takeaway and delivery every day.",
};

const BRANDING_BUCKET = "branding";
const MAX_BYTES = 2 * 1024 * 1024;

export default function RestaurantProfileSettingsPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();
  const supabase = useMemo(() => createClient(), []);
  const {
    activeBusiness,
    activeBusinessId,
    refresh: refreshBusiness,
  } = useActiveBusiness();
  const { value, setValue, update, loading, saving, save } =
    useAppSetting<RestaurantSettings>("restaurant", restaurantId, DEFAULTS);

  const baseline = useRef<RestaurantSettings | null>(null);
  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = value;
  }, [loading, value]);

  const logoInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<"logo" | "cover" | null>(null);

  async function handleSubmit() {
    const result = await save(value);
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    baseline.current = value;
    toast("Restaurant profile saved.");
  }

  async function uploadBrand(kind: "logo" | "cover", file: File) {
    if (!restaurantId || !activeBusinessId) {
      toast("Select a business before uploading branding.", "danger");
      return;
    }
    if (!file.type.startsWith("image/")) {
      toast("Please choose an image file.", "danger");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast("Image must be 2 MB or smaller.", "danger");
      return;
    }
    setUploading(kind);
    const safeName = file.name.replace(/[^a-zA-Z0-9.]+/g, "_");
    const path = `${restaurantId}/${kind}-${Date.now()}-${safeName}`;
    const { error: uploadError } = await supabase.storage
      .from(BRANDING_BUCKET)
      .upload(path, file, { cacheControl: "3600", upsert: true });
    if (uploadError) {
      setUploading(null);
      toast(uploadError.message, "danger");
      return;
    }
    const { data: publicUrl } = supabase.storage
      .from(BRANDING_BUCKET)
      .getPublicUrl(path);
    const column = kind === "logo" ? "logo_url" : "cover_url";
    const { error } = await supabase
      .from("businesses")
      .update({ [column]: publicUrl.publicUrl })
      .eq("id", activeBusinessId);
    setUploading(null);
    if (error) {
      toast(error.message, "danger");
      return;
    }
    refreshBusiness();
    toast(kind === "logo" ? "Logo updated." : "Cover image updated.", "success");
  }

  async function removeBrand(kind: "logo" | "cover") {
    if (!activeBusinessId) return;
    setUploading(kind);
    const column = kind === "logo" ? "logo_url" : "cover_url";
    const { error } = await supabase
      .from("businesses")
      .update({ [column]: null })
      .eq("id", activeBusinessId);
    setUploading(null);
    if (error) {
      toast(error.message, "danger");
      return;
    }
    refreshBusiness();
    toast(kind === "logo" ? "Logo removed." : "Cover image removed.");
  }

  function onFileChange(
    kind: "logo" | "cover",
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void uploadBrand(kind, file);
  }

  const busy = uploading !== null;

  return (
    <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
      <PageHeader
        title="Restaurant Profile"
        description="Public details and branding displayed to customers."
      />

      <Card>
        <CardHeader>
          <CardTitle>Contact details</CardTitle>
        </CardHeader>
        <CardBody className="space-y-5">
          <Field label="Address line 1">
            <Input
              value={value.address1}
              onChange={(event) => update({ address1: event.target.value })}
              placeholder="Street address"
            />
          </Field>
          <Field label="Address line 2">
            <Input
              value={value.address2}
              onChange={(event) => update({ address2: event.target.value })}
              placeholder="Area, district"
            />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="City">
              <Input
                value={value.city}
                onChange={(event) => update({ city: event.target.value })}
                placeholder="City"
              />
            </Field>
            <Field label="Region">
              <Input
                value={value.region}
                onChange={(event) => update({ region: event.target.value })}
                placeholder="Region / province"
              />
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Phone">
              <Input
                type="tel"
                value={value.phone}
                onChange={(event) => update({ phone: event.target.value })}
                placeholder="+232 XX XXX XXX"
              />
            </Field>
            <Field label="Email">
              <Input
                type="email"
                value={value.email}
                onChange={(event) => update({ email: event.target.value })}
                placeholder="name@example.com"
              />
            </Field>
          </div>
          <Field label="Short description" hint="A brief introduction shown on your customer menu.">
            <Textarea
              value={value.description}
              onChange={(event) => update({ description: event.target.value })}
              placeholder="Tell customers about your restaurant"
            />
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <div>
            <CardTitle>Branding</CardTitle>
            <p className="mt-0.5 text-xs text-muted">
              Applies to{" "}
              <span className="font-medium text-foreground">
                {activeBusiness?.name ?? "the active business"}
              </span>
              . Shown in the header, on printed receipts and on the guest menu.
            </p>
          </div>
          <ImageIcon className="h-4 w-4 text-muted" />
        </CardHeader>
        <CardBody className="grid gap-5 sm:grid-cols-2">
          <div>
            <Field label="Logo" hint="PNG or SVG, up to 2 MB.">
              <div className="flex items-center gap-4 rounded-xl border border-dashed border-border bg-background p-4">
                <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary-light text-primary">
                  {activeBusiness?.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeBusiness.logoUrl}
                      alt="Business logo"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="h-7 w-7" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">Upload logo</p>
                  <p className="text-xs text-muted">Square works best.</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(event) => onFileChange("logo", event)}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      type="button"
                      disabled={busy}
                      onClick={() => logoInputRef.current?.click()}
                    >
                      {uploading === "logo" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                      Choose file
                    </Button>
                    {activeBusiness?.logoUrl ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        disabled={busy}
                        onClick={() => void removeBrand("logo")}
                      >
                        <Trash2 className="h-4 w-4" />
                        Remove
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            </Field>
          </div>
          <div>
            <Field label="Cover image" hint="1600 × 600px recommended, up to 2 MB.">
              <div className="flex items-center gap-4 rounded-xl border border-dashed border-border bg-background p-4">
                <span className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary-light text-primary">
                  {activeBusiness?.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeBusiness.coverUrl}
                      alt="Business cover"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="h-7 w-7" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-foreground">Upload cover</p>
                  <p className="text-xs text-muted">Wide banner image.</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <input
                      ref={coverInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(event) => onFileChange("cover", event)}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      type="button"
                      disabled={busy}
                      onClick={() => coverInputRef.current?.click()}
                    >
                      {uploading === "cover" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                      Choose file
                    </Button>
                    {activeBusiness?.coverUrl ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        disabled={busy}
                        onClick={() => void removeBrand("cover")}
                      >
                        <Trash2 className="h-4 w-4" />
                        Remove
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            </Field>
          </div>
        </CardBody>
      </Card>

      <div className="flex items-center justify-end gap-2">
        <Button
          variant="ghost"
          type="button"
          onClick={() => {
            if (baseline.current) setValue(baseline.current);
          }}
        >
          Cancel
        </Button>
        <SaveButton label="Save profile" disabled={saving} />
      </div>
    </SettingsForm>
  );
}
