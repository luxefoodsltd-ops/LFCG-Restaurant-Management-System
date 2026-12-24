"use client";

import { useMemo, useState } from "react";
import { Send, Trash2, UserPlus } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select } from "@/components/ui/input";
import { DataTable, type Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { formatDate } from "@/lib/format";
import { BUILT_IN_ROLES, isCrossBusinessRole } from "@/lib/permissions";
import { inviteStaffUser } from "../settings/users/actions";

type StaffRow = {
  id: string;
  full_name: string;
  email: string | null;
  role: string | null;
  status: string | null;
  created_at: string | null;
  business_id: string | null;
};

type RoleRow = {
  id: string;
  name: string;
};

type Invite = {
  id: string;
  name: string;
  email: string;
  role: string;
  sent: string | null;
  businessId: string | null;
};

export default function InvitePage() {
  const { restaurant } = usePanelUser();
  const { activeBusinessId, businesses } = useActiveBusiness();
  const restaurantId = restaurant?.id ?? null;
  const { toast } = useToast();

  const { rows, remove, refresh } = useSupabaseTable<StaffRow>("staff_directory", {
    restaurantId,
    businessId: activeBusinessId,
    orderBy: { column: "full_name" },
  });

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

  const pending = useMemo<Invite[]>(
    () =>
      rows
        .filter((row) => (row.status ?? "").toLowerCase() === "invited")
        .map((row) => ({
          id: row.id,
          name: row.full_name,
          email: row.email ?? "",
          role: row.role ?? "",
          sent: row.created_at,
          businessId: row.business_id,
        })),
    [rows],
  );

  const businessName = useMemo(
    () => (id: string | null) =>
      id ? businesses.find((business) => business.id === id)?.name ?? "—" : "All businesses",
    [businesses],
  );

  const [form, setForm] = useState({ name: "", email: "", role: "Cashier", businessId: "" });
  const [sending, setSending] = useState(false);

  async function sendInvite() {
    if (!restaurantId) {
      toast("Restaurant not loaded yet.", "danger");
      return;
    }
    if (!form.name.trim() || !form.email.trim()) {
      toast("Please enter a name and email address.", "danger");
      return;
    }
    if (!isCrossBusinessRole(form.role) && !form.businessId) {
      toast("Select the business this user is allowed to access.", "danger");
      return;
    }
    setSending(true);
    try {
      const { error } = await inviteStaffUser({
        restaurantId,
        businessId: isCrossBusinessRole(form.role) ? null : form.businessId || null,
        fullName: form.name.trim(),
        email: form.email.trim(),
        role: form.role,
      });
      if (error) {
        toast(error, "danger");
        return;
      }
      toast("Invitation sent.", "success");
      setForm({ name: "", email: "", role: "Cashier", businessId: "" });
      await refresh();
    } finally {
      setSending(false);
    }
  }

  async function resend(invite: Invite) {
    if (!restaurantId) return;
    const { error } = await inviteStaffUser({
      restaurantId,
      businessId: isCrossBusinessRole(invite.role) ? null : invite.businessId,
      fullName: invite.name,
      email: invite.email,
      role: invite.role,
    });
    if (error) {
      toast(error, "danger");
      return;
    }
    toast("Invitation re-sent.", "success");
    await refresh();
  }

  async function cancel(invite: Invite) {
    const { error } = await remove(invite.id);
    if (error) {
      toast(error, "danger");
      return;
    }
    toast("Invitation cancelled.", "danger");
  }

  const columns: Column<Invite>[] = [
    {
      key: "email",
      header: "Invitee",
      render: (row) => (
        <div>
          <p className="font-medium text-foreground">{row.name}</p>
          <p className="text-xs text-muted">{row.email || "—"}</p>
        </div>
      ),
    },
    {
      key: "role",
      header: "Role",
      render: (row) => <Badge tone="info">{row.role || "—"}</Badge>,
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
    { key: "sent", header: "Sent", render: (row) => formatDate(row.sent) },
    {
      key: "status",
      header: "Status",
      render: () => <Badge tone="warning">Pending</Badge>,
    },
    {
      key: "__actions",
      header: "",
      className: "text-right",
      render: (row) => (
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => resend(row)}>
            <Send className="h-3.5 w-3.5" />
            Resend
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-danger hover:bg-red-50"
            onClick={() => cancel(row)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Cancel
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Invite Team Members"
        description="Send panel invitations and keep track of pending invites for Luxe Foods Limited."
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>Send an invite</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            <Field label="Full name">
              <Input
                value={form.name}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, name: event.target.value }))
                }
                placeholder="e.g. Mariama Turay"
              />
            </Field>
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
            <Button onClick={sendInvite} disabled={sending} className="w-full">
              <UserPlus className="h-4 w-4" />
              {sending ? "Sending..." : "Send invite"}
            </Button>
          </CardBody>
        </Card>

        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>Pending invitations</CardTitle>
            </CardHeader>
            <DataTable
              columns={columns}
              rows={pending}
              getRowKey={(row) => row.id}
              empty={
                <p className="text-sm text-muted">
                  No pending invitations. New invites you send will appear here.
                </p>
              }
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
