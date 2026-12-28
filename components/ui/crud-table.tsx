"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { Image as ImageIcon, Film, Loader2, Plus, Search, Trash2, UploadCloud } from "lucide-react";
import { Button } from "./button";
import { Card } from "./card";
import { DataTable, type Column } from "./data-table";
import { Field, Input, Label, Select, Textarea } from "./input";
import { Modal } from "./modal";
import { useToast } from "@/components/providers/toast-provider";
import { cn } from "@/lib/utils";

export type CrudFieldType =
  | "text"
  | "number"
  | "select"
  | "checkbox"
  | "textarea"
  | "date"
  | "time"
  | "image"
  | "options";

/** A single name + price row in an "options" field. */
export type CrudOption = { name: string; price: string };

export type CrudField<T> = {
  key: keyof T & string;
  label: string;
  type?: CrudFieldType;
  options?: string[];
  placeholder?: string;
  hint?: string;
  span?: 1 | 2;
  step?: string;
  /** Accepted file types for image/media fields, e.g. "image/*,video/*". */
  accept?: string;
  /** When true the field is not required to save the record. */
  optional?: boolean;
};

export type CrudFilter<T> = {
  key: keyof T & string;
  label: string;
  options: string[];
};

function defaultForm<T extends { id: string }>(
  fields: CrudField<T>[],
  row: T | null,
): Record<string, unknown> {
  const next: Record<string, unknown> = {};
  for (const field of fields) {
    const value = row ? (row as Record<string, unknown>)[field.key] : undefined;
    if (value !== undefined) {
      next[field.key] = value;
    } else if (field.type === "checkbox") {
      next[field.key] = false;
    } else if (field.type === "select") {
      next[field.key] = field.options?.[0] ?? "";
    } else if (field.type === "options") {
      next[field.key] = [];
    } else {
      next[field.key] = "";
    }
  }
  return next;
}

export function CrudTable<T extends { id: string }>({
  initialRows,
  columns,
  fields,
  searchKeys,
  searchPlaceholder = "Search...",
  filter,
  addLabel = "Add new",
  itemName = "record",
  modalTitleAdd,
  modalTitleEdit,
  makeId,
  empty,
  allowDuplicate = false,
  allowDelete = true,
  idPrefix = "NEW",
  rows: controlledRows,
  onCreate,
  onUpdate,
  onDelete,
  onUploadImage,
  actionSlot,
}: {
  initialRows: T[];
  columns: Column<T>[];
  fields: CrudField<T>[];
  searchKeys?: (keyof T & string)[];
  searchPlaceholder?: string;
  filter?: CrudFilter<T>;
  addLabel?: string;
  itemName?: string;
  modalTitleAdd?: string;
  modalTitleEdit?: string;
  makeId?: (draft: Record<string, unknown>) => string;
  empty?: ReactNode;
  allowDuplicate?: boolean;
  allowDelete?: boolean;
  idPrefix?: string;
  /** Controlled data source (e.g. Supabase realtime). Falls back to local state. */
  rows?: T[];
  onCreate?: (payload: Record<string, unknown>) => void | Promise<void>;
  onUpdate?: (row: T, payload: Record<string, unknown>) => void | Promise<void>;
  onDelete?: (row: T) => void | Promise<void>;
  /** Uploads a picked image file and returns its public URL (for image fields). */
  onUploadImage?: (file: File, field: CrudField<T>) => Promise<string | null>;
  /** Optional extra controls rendered before the "add" button. */
  actionSlot?: ReactNode;
}) {
  const { toast } = useToast();
  const [internalRows, setInternalRows] = useState<T[]>(initialRows);
  const rows = controlledRows ?? internalRows;
  const [query, setQuery] = useState("");
  const [filterValue, setFilterValue] = useState("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<T | null>(null);
  const [form, setForm] = useState<Record<string, unknown>>(() =>
    defaultForm(fields, null),
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter((row) => {
      const record = row as Record<string, unknown>;
      if (filter && filterValue !== "all") {
        if (String(record[filter.key] ?? "") !== filterValue) return false;
      }
      if (!needle) return true;
      const keys =
        searchKeys && searchKeys.length
          ? searchKeys
          : (Object.keys(record) as (keyof T & string)[]);
      return keys.some((key) =>
        String(record[key] ?? "")
          .toLowerCase()
          .includes(needle),
      );
    });
  }, [rows, query, filter, filterValue, searchKeys]);

  function nextId() {
    if (makeId) return makeId(form);
    return `${idPrefix}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  }

  function openAdd() {
    setEditing(null);
    setForm(defaultForm(fields, null));
    setOpen(true);
  }

  function openEdit(row: T) {
    setEditing(row);
    setForm(defaultForm(fields, row));
    setOpen(true);
  }

  function buildPayload(): Record<string, unknown> {
    const payload: Record<string, unknown> = { ...form };
    for (const field of fields) {
      if (field.type === "number") {
        const parsed = Number(payload[field.key]);
        payload[field.key] = Number.isFinite(parsed) ? parsed : 0;
      }
    }
    return payload;
  }

  function save() {
    const missing = fields.find(
      (field) =>
        !field.optional &&
        field.type !== "checkbox" &&
        field.type !== "options" &&
        String(form[field.key] ?? "").trim() === "",
    );
    if (missing) {
      toast(`Please fill in "${missing.label}".`, "danger");
      return;
    }
    const payload = buildPayload();
    if (editing) {
      if (onUpdate) {
        void Promise.resolve(onUpdate(editing, payload)).then(() =>
          toast("Changes saved."),
        );
      } else {
        setInternalRows((prev) =>
          prev.map((row) =>
            row.id === editing.id ? ({ ...row, ...payload } as T) : row,
          ),
        );
        toast("Changes saved.");
      }
    } else {
      if (onCreate) {
        void Promise.resolve(onCreate(payload)).then(() =>
          toast(`${capitalize(itemName)} added.`),
        );
      } else {
        setInternalRows((prev) => [
          { ...(payload as object), id: nextId() } as T,
          ...prev,
        ]);
        toast(`${capitalize(itemName)} added.`);
      }
    }
    setOpen(false);
  }

  function duplicate(row: T) {
    if (onCreate) {
      const copy: Record<string, unknown> = { ...(row as Record<string, unknown>) };
      delete copy.id;
      void Promise.resolve(onCreate(copy)).then(() =>
        toast(`${capitalize(itemName)} duplicated.`, "info"),
      );
      return;
    }
    const copy = { ...row, id: nextId() } as T;
    setInternalRows((prev) => [copy, ...prev]);
    toast(`${capitalize(itemName)} duplicated.`, "info");
  }

  function remove(row: T) {
    if (onDelete) {
      void Promise.resolve(onDelete(row)).then(() =>
        toast(`${capitalize(itemName)} deleted.`, "danger"),
      );
      return;
    }
    setInternalRows((prev) => prev.filter((item) => item.id !== row.id));
    toast(`${capitalize(itemName)} deleted.`, "danger");
  }

  const allColumns: Column<T>[] = [
    ...columns,
    {
      key: "__actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => openEdit(row)}>
            Edit
          </Button>
          {allowDuplicate ? (
            <Button variant="outline" size="sm" onClick={() => duplicate(row)}>
              Duplicate
            </Button>
          ) : null}
          {allowDelete ? (
            <Button
              variant="ghost"
              size="sm"
              className="text-danger hover:bg-red-50"
              onClick={() => remove(row)}
            >
              Delete
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <>
      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative sm:max-w-xs sm:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={searchPlaceholder}
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-2">
            {filter ? (
              <Select
                value={filterValue}
                onChange={(event) => setFilterValue(event.target.value)}
                className="sm:w-52"
              >
                <option value="all">{filter.label}</option>
                {filter.options.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            ) : null}
            {actionSlot}
            <Button onClick={openAdd}>
              <Plus className="h-4 w-4" />
              {addLabel}
            </Button>
          </div>
        </div>
        <DataTable
          columns={allColumns}
          rows={filtered}
          getRowKey={(row) => row.id}
          empty={empty}
        />
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={
          editing
            ? modalTitleEdit ?? `Edit ${itemName}`
            : modalTitleAdd ?? `Add ${itemName}`
        }
        description={
          editing
            ? "Update the details below and save your changes."
            : `Fill in the details to create a new ${itemName}.`
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save}>
              {editing ? "Save changes" : `Add ${itemName}`}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {fields.map((field) => {
            const value = form[field.key];
            const control = renderControl(
              field,
              value,
              (next) => setForm((prev) => ({ ...prev, [field.key]: next })),
              onUploadImage,
            );
            if (field.type === "checkbox") {
              return (
                <div
                  key={field.key}
                  className={cn(field.span === 2 && "sm:col-span-2")}
                >
                  {control}
                </div>
              );
            }
            return (
              <div
                key={field.key}
                className={cn(field.span === 2 && "sm:col-span-2")}
              >
                <Field label={field.label} hint={field.hint}>
                  {control}
                </Field>
              </div>
            );
          })}
        </div>
      </Modal>
    </>
  );
}

function renderControl<T extends { id: string }>(
  field: CrudField<T>,
  value: unknown,
  onChange: (next: unknown) => void,
  onUploadImage?: (file: File, field: CrudField<T>) => Promise<string | null>,
): ReactNode {
  if (field.type === "checkbox") {
    return (
      <label className="flex h-10 items-center gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(event) => onChange(event.target.checked)}
          className="h-4 w-4 rounded border-border accent-primary"
        />
        {field.placeholder ?? field.label}
      </label>
    );
  }
  if (field.type === "select") {
    return (
      <Select
        value={String(value ?? "")}
        onChange={(event) => onChange(event.target.value)}
      >
        {field.options?.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </Select>
    );
  }
  if (field.type === "textarea") {
    return (
      <Textarea
        value={String(value ?? "")}
        placeholder={field.placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  if (field.type === "image") {
    return (
      <ImageFieldControl
        field={field}
        value={String(value ?? "")}
        onChange={onChange}
        onUploadImage={onUploadImage}
      />
    );
  }
  if (field.type === "options") {
    return <OptionsFieldControl value={value} onChange={onChange} />;
  }
  return (
    <Input
      type={
        field.type === "number"
          ? "number"
          : field.type === "date"
            ? "date"
            : field.type === "time"
              ? "time"
              : "text"
      }
      step={field.step}
      value={String(value ?? "")}
      placeholder={field.placeholder}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function OptionsFieldControl({
  value,
  onChange,
}: {
  value: unknown;
  onChange: (next: unknown) => void;
}) {
  const rows: CrudOption[] = Array.isArray(value) ? (value as CrudOption[]) : [];

  function setRow(index: number, patch: Partial<CrudOption>) {
    onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  return (
    <div className="space-y-2">
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border bg-background px-3 py-2 text-xs text-muted">
          No options — this dish is sold at the single baseline price above. Add
          options when it comes in variants (e.g. Fish or Chicken at different
          prices).
        </p>
      ) : null}
      {rows.map((row, index) => (
        <div key={index} className="flex items-center gap-2">
          <Input
            value={row.name}
            placeholder="Option name (e.g. Fish)"
            onChange={(event) => setRow(index, { name: event.target.value })}
            className="flex-1"
          />
          <Input
            type="number"
            step="0.01"
            value={row.price}
            placeholder="Price"
            onChange={(event) => setRow(index, { price: event.target.value })}
            className="w-28"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Remove option"
            className="text-danger hover:bg-red-50"
            onClick={() => onChange(rows.filter((_, i) => i !== index))}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onChange([...rows, { name: "", price: "" }])}
      >
        <Plus className="h-3.5 w-3.5" />
        Add option
      </Button>
    </div>
  );
}

function ImageFieldControl<T extends { id: string }>({
  field,
  value,
  onChange,
  onUploadImage,
}: {
  field: CrudField<T>;
  value: string;
  onChange: (next: unknown) => void;
  onUploadImage?: (file: File, field: CrudField<T>) => Promise<string | null>;
}) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!onUploadImage) {
      toast("Image uploads are not available on this screen.", "danger");
      return;
    }
    setUploading(true);
    try {
      const url = await onUploadImage(file, field);
      if (url) onChange(url);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Upload failed.", "danger");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-border bg-background p-3">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-primary-light text-primary">
          {value ? (
            isVideoMedia(value, field) ? (
              <Film className="h-6 w-6" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={value} alt={field.label} className="h-full w-full object-cover" />
            )
          ) : (
            <ImageIcon className="h-6 w-6" />
          )}
        </span>
        <div className="min-w-0">
          <input
            ref={inputRef}
            type="file"
            accept={field.accept ?? "image/*"}
            className="hidden"
            onChange={handleFile}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UploadCloud className="h-4 w-4" />
              )}
              {uploading ? "Uploading…" : value ? "Change" : "Upload"}
            </Button>
            {value ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-danger hover:bg-red-50"
                disabled={uploading}
                onClick={() => onChange("")}
              >
                Remove
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      <Input
        value={value}
        placeholder={field.placeholder ?? "https://…"}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

function capitalize(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

const IMAGE_EXTENSION = /\.(png|jpe?g|gif|webp|avif|svg|bmp)(\?|#|$)/i;

/** True when a media field that accepts video is holding a (likely) video URL. */
function isVideoMedia<T extends { id: string }>(value: string, field: CrudField<T>) {
  if (!field.accept?.includes("video")) return false;
  return !IMAGE_EXTENSION.test(value);
}
