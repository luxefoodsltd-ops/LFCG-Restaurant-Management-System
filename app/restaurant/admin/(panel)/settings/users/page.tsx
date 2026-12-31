"use client";

import { useCallback, useMemo, useState } from "react";
import { Check, Copy, Mail, Pencil, Plus, Send, Trash2, UserPlus } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Field, Input, Select } from "@/components/ui/input";
import { DataTable, type Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { formatDate } from "@/lib/format";
import { addStaffUser, deleteStaffUser, inviteStaffUser, setStaffAccess } from "./actions";
import { BUILT_IN_ROLES, isCrossBusinessRole } from "@/lib/permissions";
import { PAYOUT_METHODS, PAYOUT_PROVIDERS } from "@/lib/payouts";

type User = {
  id: string;
  userId: string | null;
  name: string;
  email: string;
  role: string;
  status: "Active" | "Invited" | "Suspended";
  added: string | null;
  businessId: string | null;
  payoutMethod: string | null;
  payoutAccountNumber: string | null;
  payoutAccountName: string | null;
  payoutProvider: string | null;
};

type StaffRow = {
  id: string;
  user_id: string | null;
  full_name: string;
  email: string | null;
  role: string | null;
  status: string | null;
  created_at: string | null;
  business_id: string | null;
  payout_method: string | null;
  payout_account_number: string | null;
  payout_account_name: string | null;
  payout_provider: string | null;
};

type RoleRow = {
  id: string;
  name: string;
};

type ModalMode = "add" | "invite" | "edit";

type FormState = {
  name: string;
  email: string;
  role: string;
  status: string;
  password: string;
  businessId: string;
  payoutMethod: string;
  payoutAccountNumber: string;
  payoutAccountName: string;
  payoutProvider: string;
};

const statusOptions = ["Active", "Invited", "Suspended"];

const emptyForm: FormState = {
  name: "",
  email: "",
  role: "Cashier",
  status: "Active",
  password: "",
  businessId: "",
  payoutMethod: "",
  payoutAccountNumber: "",
  payoutAccountName: "",
  payoutProvider: "",
};

const roleTone: Record<string, "primary" | "info" | "warning" | "neutral"> = {
  Owner: "primary",
  Admin: "primary",
  Manager: "info",
  Cashier: "warning",
  Server: "neutral",
  Kitchen: "neutral",
};

const statusTone: Record<User["status"], "success" | "warning" | "danger"> = {
  Active: "success",
  Invited: "warning",
  Suspended: "danger",
};

export default function UsersSettingsPage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId, businesses } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();

  const { rows, update, refresh } = useSupabaseTable<StaffRow>(
    "staff_directory",
    { restaurantId, orderBy: { column: "full_name" } },
  );

  const { rows: roleRows } = useSupabaseTable<RoleRow>("roles", {
    restaurantId,
    orderBy: { column: "name" },
  });

  const roleOptions = useMemo(() => {
    const names = new Set<string>(BUILT_IN_ROLES);
    for (const role of roleRows) if (role.name) names.add(role.name);
    const extras = [...names]
      .filter((name) => !BUILT_IN_ROLES.includes(name))
      .sort();
    return [...BUILT_IN_ROLES.filter((name) => names.has(name)), ...extras];
  }, [roleRows]);

  const users = useMemo<User[]>(
    () =>
      rows.map((row) => ({
        id: row.id,
        userId: row.user_id,
        name: row.full_name,
        email: row.email ?? "",
        role: row.role ?? "",
        status: (row.status as User["status"] | null) ?? "Active",
        added: row.created_at,
        businessId: row.business_id,
        payoutMethod: row.payout_method,
        payoutAccountNumber: row.payout_account_number,
        payoutAccountName: row.payout_account_name,
        payoutProvider: row.payout_provider,
      })),
    [rows],
  );

  const businessName = useCallback(
    (id: string | null) =>
      id ? businesses.find((business) => business.id === id)?.name ?? "—" : "All businesses",
    [businesses],
  );

  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ModalMode>("invite");
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [shareLink, setShareLink] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);

  async function copyShareLink() {
    if (!shareLink) return;
    try {
      await navigator.clipboard.writeText(shareLink);
      setShareCopied(true);
      toast("Invite link copied.", "success");
      window.setTimeout(() => setShareCopied(false), 2000);
    } catch {
      toast("Could not copy automatically — select and copy the link manually.", "danger");
    }
  }

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return users.filter((user) => {
      if (roleFilter !== "all" && user.role !== roleFilter) return false;
      if (!needle) return true;
      return (
        user.name.toLowerCase().includes(needle) ||
        user.email.toLowerCase().includes(needle)
      );
    });
  }, [users, query, roleFilter]);

  function openAdd() {
    setMode("add");
    setEditing(null);
    setForm({ ...emptyForm, businessId: activeBusinessId ?? "" });
    setOpen(true);
  }

  function openInvite() {
    setMode("invite");
    setEditing(null);
    setForm({ ...emptyForm, businessId: activeBusinessId ?? "" });
    setOpen(true);
  }

  function openEdit(user: User) {
    setMode("edit");
    setEditing(user);
    setForm({
      name: user.name,
      email: user.email,
      role: roleOptions.includes(user.role) ? user.role : roleOptions[0],
      status: statusOptions.includes(user.status) ? user.status : statusOptions[0],
      password: "",
      businessId: user.businessId ?? activeBusinessId ?? "",
      payoutMethod: user.payoutMethod ?? "",
      payoutAccountNumber: user.payoutAccountNumber ?? "",
      payoutAccountName: user.payoutAccountName ?? "",
      payoutProvider: user.payoutProvider ?? "",
    });
    setOpen(true);
  }

  async function submit() {
    if (!restaurantId) {
      toast("Restaurant not loaded yet.", "danger");
      return;
    }
    const name = form.name.trim();
    const email = form.email.trim();
    if (!name) {
      toast("Please enter the user's full name.", "danger");
      return;
    }
    if (!email) {
      toast("Please enter an email address.", "danger");
      return;
    }
    if (mode === "add" && form.password.trim().length < 6) {
      toast("Password must be at least 6 characters.", "danger");
      return;
    }
    if (!isCrossBusinessRole(form.role) && !form.businessId) {
      toast("Select the business this user is allowed to access.", "danger");
      return;
    }

    setSaving(true);
    try {
      if (mode === "edit" && editing) {
        const { error } = await update(editing.id, {
          full_name: name,
          email,
          role: form.role,
          status: form.status,
          business_id: form.businessId || null,
          payout_method: form.payoutMethod || null,
          payout_account_number: form.payoutAccountNumber.trim() || null,
          payout_account_name: form.payoutAccountName.trim() || null,
          payout_provider: form.payoutProvider.trim() || null,
        });
        if (error) {
          toast(error, "danger");
          return;
        }
        if (editing.userId) {
          const accessResult = await setStaffAccess({
            restaurantId,
            userId: editing.userId,
            role: form.role,
            businessId: form.businessId || null,
          });
          if (accessResult.error) {
            toast(accessResult.error, "danger");
            return;
          }
        }
        toast("Changes saved.", "success");
      } else if (mode === "invite") {
        const { error, inviteLink: link } = await inviteStaffUser({
          restaurantId,
          businessId: form.businessId || null,
          fullName: name,
          email,
          role: form.role,
          payoutMethod: form.payoutMethod || null,
          payoutAccountNumber: form.payoutAccountNumber.trim() || null,
          payoutAccountName: form.payoutAccountName.trim() || null,
          payoutProvider: form.payoutProvider.trim() || null,
        });
        if (error) {
          toast(error, "danger");
          return;
        }
        if (link) {
          setShareCopied(false);
          setShareLink(link);
          toast("Invite created, but the email could not be sent. Share the link below.", "warning");
        } else {
          toast("Invitation sent.", "success");
        }
      } else {
        const { error } = await addStaffUser({
          restaurantId,
          businessId: form.businessId || null,
          fullName: name,
          email,
          role: form.role,
          password: form.password,
          payoutMethod: form.payoutMethod || null,
          payoutAccountNumber: form.payoutAccountNumber.trim() || null,
          payoutAccountName: form.payoutAccountName.trim() || null,
          payoutProvider: form.payoutProvider.trim() || null,
        });
        if (error) {
          toast(error, "danger");
          return;
        }
        toast("User added.", "success");
      }
      setOpen(false);
      setEditing(null);
      setForm(emptyForm);
      await refresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleResend(user: User) {
    if (!restaurantId || !user.email) {
      toast("This user has no email on file.", "danger");
      return;
    }
    const { error, inviteLink: link } = await inviteStaffUser({
      restaurantId,
      businessId: isCrossBusinessRole(user.role) ? null : user.businessId,
      fullName: user.name,
      email: user.email,
      role: user.role,
    });
    if (error) {
      toast(error, "danger");
      return;
    }
    if (link) {
      setShareCopied(false);
      setShareLink(link);
      toast("Invite refreshed, but the email could not be sent. Share the link below.", "warning");
      return;
    }
    toast("Invitation re-sent.", "success");
    await refresh();
  }

  async function handleDelete(user: User) {
    if (!restaurantId) {
      toast("Restaurant not loaded yet.", "danger");
      return;
    }
    const confirmed = window.confirm(
      `Delete ${user.name}? This permanently removes their account — they will no longer be able to sign in, and the email can be reused afterwards.`,
    );
    if (!confirmed) return;
    const { error } = await deleteStaffUser({ restaurantId, staffId: user.id });
    if (error) {
      toast(error, "danger");
      return;
    }
    toast("User deleted.", "success");
    await refresh();
  }

  const columns: Column<User>[] = [
    {
      key: "name",
      header: "Name",
      render: (row) => (
        <span className="font-medium text-foreground">{row.name}</span>
      ),
    },
    {
      key: "email",
      header: "Email",
      render: (row) => (
        <span className="flex items-center gap-2">
          <Mail className="h-4 w-4 text-muted" />
          {row.email || "—"}
        </span>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (row) => <Badge tone={roleTone[row.role] ?? "neutral"}>{row.role || "—"}</Badge>,
    },
    {
      key: "business",
      header: "Business",
      render: (row) =>
        isCrossBusinessRole(row.role) ? (
          <span className="text-muted">All businesses</span>
        ) : (
          businessName(row.businessId)
        ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => <Badge tone={statusTone[row.status]}>{row.status}</Badge>,
    },
    {
      key: "added",
      header: "Added",
      render: (row) => formatDate(row.added),
    },
    {
      key: "__actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <div className="flex justify-end gap-2">
          {row.status === "Invited" ? (
            <Button variant="outline" size="sm" onClick={() => handleResend(row)}>
              <Send className="h-3.5 w-3.5" />
              Resend
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" onClick={() => openEdit(row)}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-danger hover:bg-red-50"
            onClick={() => handleDelete(row)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        </div>
      ),
    },
  ];

  const providerOptions = form.payoutMethod
    ? PAYOUT_PROVIDERS[form.payoutMethod as keyof typeof PAYOUT_PROVIDERS] ?? []
    : [];

  const modalTitle =
    mode === "add" ? "Add user" : mode === "invite" ? "Invite user" : "Edit user";
  const modalDescription =
    mode === "add"
      ? "Create an account the user can sign in with right away."
      : mode === "invite"
        ? "Send a panel invitation email and add them to your team directory."
        : "Update this team member's details.";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        description="Manage staff accounts and their access to the platform."
        actions={
          <>
            <Button variant="outline" onClick={openInvite}>
              <Send className="h-4 w-4" />
              Invite user
            </Button>
            <Button onClick={openAdd}>
              <UserPlus className="h-4 w-4" />
              Add user
            </Button>
          </>
        }
      />

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search users..."
            className="sm:max-w-xs"
          />
          <Select
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value)}
            className="sm:w-52"
          >
            <option value="all">All roles</option>
            {roleOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </Select>
        </div>
        <DataTable
          columns={columns}
          rows={filtered}
          getRowKey={(row) => row.id}
          empty={
            <p className="text-sm text-muted">
              No users yet. Use “Add user” or “Invite user” to get started.
            </p>
          }
        />
      </Card>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={modalTitle}
        description={modalDescription}
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={saving}>
              {mode === "add" ? (
                <>
                  <Plus className="h-4 w-4" />
                  {saving ? "Adding..." : "Add user"}
                </>
              ) : mode === "invite" ? (
                <>
                  <Send className="h-4 w-4" />
                  {saving ? "Sending..." : "Send invite"}
                </>
              ) : saving ? (
                "Saving..."
              ) : (
                "Save changes"
              )}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label="Full name">
              <Input
                value={form.name}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, name: event.target.value }))
                }
                placeholder="e.g. Mariama Turay"
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Email address">
              <Input
                type="email"
                value={form.email}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, email: event.target.value }))
                }
                placeholder="name@luxefoodsltd.com"
              />
            </Field>
          </div>
          <Field label="Role">
            <Select
              value={form.role}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, role: event.target.value }))
              }
            >
              {roleOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Business access"
            hint={
              isCrossBusinessRole(form.role)
                ? "This role can access every business."
                : "The user will only log in to this business."
            }
          >
            <Select
              value={form.businessId}
              disabled={isCrossBusinessRole(form.role)}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, businessId: event.target.value }))
              }
            >
              <option value="">
                {isCrossBusinessRole(form.role) ? "All businesses" : "Select a business"}
              </option>
              {businesses.map((business) => (
                <option key={business.id} value={business.id}>
                  {business.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="sm:col-span-2 border-t border-border pt-4">
            <p className="text-sm font-medium text-foreground">Payout destination</p>
            <p className="text-xs text-muted">
              Where this employee receives salary payouts. Optional — leave as cash
              to pay in hand.
            </p>
          </div>
          <Field label="Payout method">
            <Select
              value={form.payoutMethod}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, payoutMethod: event.target.value }))
              }
            >
              <option value="">Cash (no live payout)</option>
              {PAYOUT_METHODS.map((method) => (
                <option key={method.value} value={method.value}>
                  {method.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label={
              form.payoutMethod === "momo"
                ? "Mobile money number"
                : form.payoutMethod === "wallet"
                  ? "Wallet ID"
                  : form.payoutMethod === "bank"
                    ? "Bank account number"
                    : "Account number"
            }
            hint={
              form.payoutMethod === "momo"
                ? "Mobile money number, e.g. 078000111."
                : form.payoutMethod === "wallet"
                  ? "Wallet identifier."
                  : form.payoutMethod === "bank"
                    ? "Bank account number."
                    : "Enable a payout method to enter details."
            }
          >
            <Input
              value={form.payoutAccountNumber}
              disabled={!form.payoutMethod}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  payoutAccountNumber: event.target.value,
                }))
              }
              placeholder={form.payoutMethod === "wallet" ? "Wallet ID" : "e.g. 078000111"}
            />
          </Field>
          {form.payoutMethod ? (
            <Field
              label="Provider"
              hint="The Monime provider that handles this destination."
            >
              <Select
                value={form.payoutProvider}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, payoutProvider: event.target.value }))
                }
              >
                <option value="">Select a provider</option>
                {providerOptions.map((provider) => (
                  <option key={provider.value} value={provider.value}>
                    {provider.label}
                  </option>
                ))}
                {form.payoutProvider &&
                !providerOptions.some(
                  (provider) => provider.value === form.payoutProvider,
                ) ? (
                  <option value={form.payoutProvider}>{form.payoutProvider}</option>
                ) : null}
              </Select>
            </Field>
          ) : null}
          {form.payoutMethod ? (
            <Field label="Account name" hint="Name on the account.">
              <Input
                value={form.payoutAccountName}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    payoutAccountName: event.target.value,
                  }))
                }
                placeholder="Account holder name"
              />
            </Field>
          ) : null}
          {mode === "edit" ? (
            <Field label="Status">
              <Select
                value={form.status}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, status: event.target.value }))
                }
              >
                {statusOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {mode === "add" ? (
            <div className="sm:col-span-2">
              <Field label="Temporary password" hint="At least 6 characters.">
                <Input
                  type="password"
                  value={form.password}
                  onChange={(event) =>
                    setForm((prev) => ({ ...prev, password: event.target.value }))
                  }
                  placeholder="Set a password for this user"
                />
              </Field>
            </div>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={Boolean(shareLink)}
        onClose={() => {
          setShareLink(null);
          setShareCopied(false);
        }}
        title="Share this invite link"
        description="The invitation email could not be sent automatically. Send this link to the person so they can set their password and sign in."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setShareLink(null);
                setShareCopied(false);
              }}
            >
              Close
            </Button>
            <Button onClick={copyShareLink}>
              {shareCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {shareCopied ? "Copied" : "Copy link"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-xl border border-border p-3">
            <p className="break-all text-xs text-foreground">{shareLink}</p>
          </div>
          <p className="text-xs text-muted">
            This link expires like a normal invite. If it stops working, use
            &ldquo;Resend&rdquo; on the user to create a fresh one.
          </p>
        </div>
      </Modal>
    </div>
  );
}
