"use client";

import { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/providers/toast-provider";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";

type TableRow = {
  id: string;
  name: string;
  area: string | null;
  qr_token: string;
};

export default function QrCodesPage() {
  const { toast } = useToast();
  const { restaurant } = usePanelUser();
  const { activeBusinessId, activeBusiness } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const slug = activeBusiness?.slug ?? restaurant?.slug ?? "";
  const businessName = activeBusiness?.name ?? restaurant?.name ?? "";

  const { rows: tables, loading } = useSupabaseTable<TableRow>("restaurant_tables", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "name" },
  });

  const [origin, setOrigin] = useState("");
  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  function orderUrl(table: TableRow) {
    return `${origin}/order/${slug}?t=${table.qr_token}`;
  }

  function canvasFor(tableId: string) {
    return document.getElementById(
      `qr-${tableId}`,
    ) as HTMLCanvasElement | null;
  }

  function downloadPng(table: TableRow) {
    const canvas = canvasFor(table.id);
    if (!canvas) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `${table.name.replace(/\s+/g, "-").toLowerCase()}-qr.png`;
    link.click();
  }

  function printTable(table: TableRow) {
    const canvas = canvasFor(table.id);
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    const win = window.open("", "_blank", "width=420,height=560");
    if (!win) return;
    win.document.write(
      `<html><head><title>${table.name} QR</title></head>` +
        `<body style="font-family:sans-serif;text-align:center;padding:32px;">` +
        `<h2 style="margin:0 0 4px;">${businessName}</h2>` +
        `<p style="margin:0 0 16px;color:#64748b;">${table.name}${
          table.area ? ` · ${table.area}` : ""
        }</p>` +
        `<img src="${dataUrl}" width="260" height="260" />` +
        `<p style="margin-top:16px;font-size:13px;color:#64748b;">Scan to view the menu & order</p>` +
        `</body></html>`,
    );
    win.document.close();
    win.focus();
    win.print();
  }

  function downloadAll() {
    if (tables.length === 0) return;
    tables.forEach((table, index) => {
      setTimeout(() => downloadPng(table), index * 250);
    });
    toast(`Downloading ${tables.length} QR codes…`);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="QR Codes"
        description="Print or download a scannable QR code for each table so guests can order from their phone."
        actions={
          <Button variant="outline" onClick={downloadAll} disabled={tables.length === 0}>
            <Download className="h-4 w-4" />
            Download all
          </Button>
        }
      />

      {tables.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted">
          {loading
            ? "Loading tables…"
            : "No tables yet. Add tables first to generate QR codes."}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {tables.map((table) => (
            <div
              key={table.id}
              className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-surface p-5 text-center shadow-sm"
            >
              <div className="flex w-full items-center justify-between">
                <div className="text-left">
                  <p className="text-sm font-semibold text-foreground">
                    {table.name}
                  </p>
                  <p className="text-xs text-muted">{table.area ?? "—"}</p>
                </div>
                <Badge tone="primary">QR</Badge>
              </div>

              <div className="rounded-xl border border-border bg-white p-3">
                <QRCodeCanvas
                  id={`qr-${table.id}`}
                  value={orderUrl(table)}
                  size={168}
                  level="M"
                  marginSize={1}
                />
              </div>

              <p className="break-all font-mono text-[10px] text-muted">
                /order/{slug}?t={table.qr_token.slice(0, 8)}…
              </p>

              <div className="grid w-full grid-cols-2 gap-2">
                <Button variant="outline" size="sm" onClick={() => downloadPng(table)}>
                  <Download className="h-4 w-4" />
                  Download
                </Button>
                <Button variant="outline" size="sm" onClick={() => printTable(table)}>
                  <Printer className="h-4 w-4" />
                  Print
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
