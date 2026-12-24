"use client";

import { useEffect, useMemo, useRef } from "react";
import { Crown, Sparkles, Gift, Users } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardTitle, CardBody } from "@/components/ui/card";
import { Input, Select, Field } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { SettingsForm, SaveButton } from "@/components/ui/settings-form";
import { Button } from "@/components/ui/button";
import { CrudTable, type CrudField } from "@/components/ui/crud-table";
import type { Column } from "@/components/ui/data-table";
import { usePanelUser } from "@/components/providers/panel-user-provider";
import { useActiveBusiness } from "@/components/providers/business-provider";
import { useToast } from "@/components/providers/toast-provider";
import { useSupabaseTable } from "@/lib/hooks/use-supabase-table";
import { useAppSetting } from "@/lib/hooks/use-app-setting";
import { formatCurrency, formatNumber } from "@/lib/format";

type Tier = {
  id: string;
  name: string;
  spendThreshold: number;
  earnRate: number;
  discount: number;
  tone: "warning" | "info" | "neutral" | "primary";
};

type LoyaltyTierRow = {
  id: string;
  name: string;
  min_points: number | null;
  reward_rate: number | null;
  discount: number | null;
};

type CustomerRow = {
  id: string;
  loyalty_points: number | null;
  total_spent: number | null;
  created_at: string;
};

type LoyaltySettings = {
  program: string;
  pointsPerSle: number;
  redemptionRate: number;
  minRedemption: number;
};

const DEFAULTS: LoyaltySettings = {
  program: "enabled",
  pointsPerSle: 1,
  redemptionRate: 100,
  minRedemption: 500,
};

const TIER_TONES: Tier["tone"][] = ["neutral", "info", "warning", "primary"];

const tierColumns: Column<Tier>[] = [
  {
    key: "name",
    header: "Tier",
    render: (row) => <Badge tone={row.tone}>{row.name}</Badge>,
  },
  {
    key: "spendThreshold",
    header: "Required spend",
    className: "text-right",
    render: (row) =>
      row.spendThreshold === 0
        ? "On sign-up"
        : formatCurrency(row.spendThreshold),
  },
  {
    key: "earnRate",
    header: "Points per SLE",
    className: "text-right",
    render: (row) => `${row.earnRate}x`,
  },
  {
    key: "discount",
    header: "Member discount",
    className: "text-right",
    render: (row) => `${row.discount}%`,
  },
];

const tierFields: CrudField<Tier>[] = [
  { key: "name", label: "Tier name", span: 2, placeholder: "e.g. Bronze" },
  {
    key: "spendThreshold",
    label: "Required spend (SLE)",
    type: "number",
    step: "1",
  },
  { key: "earnRate", label: "Points per SLE", type: "number", step: "0.1" },
  { key: "discount", label: "Member discount (%)", type: "number", step: "0.1" },
];

export default function LoyaltyPage() {
  const { restaurant } = usePanelUser();
  const restaurantId = restaurant?.id ?? null;
  const { activeBusinessId } = useActiveBusiness();
  const { toast } = useToast();

  const { rows: tierRows, insert, update, remove } =
    useSupabaseTable<LoyaltyTierRow>("loyalty_tiers", {
      restaurantId,
      businessId: activeBusinessId,
      orderBy: { column: "min_points" },
    });
  const { rows: customers } = useSupabaseTable<CustomerRow>("customers", {
    restaurantId,
    businessId: activeBusinessId,
    select: "id, loyalty_points, total_spent, created_at",
  });

  const { value, setValue, update: updateSetting, loading, saving, save } =
    useAppSetting<LoyaltySettings>("loyalty", restaurantId, DEFAULTS);

  const baseline = useRef<LoyaltySettings | null>(null);
  useEffect(() => {
    if (!loading && baseline.current === null) baseline.current = value;
  }, [loading, value]);

  const tiers = useMemo<Tier[]>(
    () =>
      tierRows.map((row, index) => ({
        id: row.id,
        name: row.name,
        spendThreshold: Number(row.min_points ?? 0),
        earnRate: Number(row.reward_rate ?? 0),
        discount: Number(row.discount ?? 0),
        tone: TIER_TONES[index % TIER_TONES.length],
      })),
    [tierRows],
  );

  const stats = useMemo(() => {
    const now = new Date();
    const points = customers.reduce(
      (sum, row) => sum + Number(row.loyalty_points ?? 0),
      0,
    );
    const joinedThisMonth = customers.filter((row) => {
      const date = new Date(row.created_at);
      return (
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth()
      );
    }).length;
    const topThreshold = tiers.reduce(
      (max, tier) => Math.max(max, tier.spendThreshold),
      0,
    );
    const topTierMembers = customers.filter(
      (row) => Number(row.total_spent ?? 0) >= topThreshold && topThreshold > 0,
    ).length;
    return {
      members: customers.length,
      points,
      joinedThisMonth,
      topTierMembers,
    };
  }, [customers, tiers]);

  function toFields(payload: Record<string, unknown>) {
    return {
      name: String(payload.name ?? ""),
      min_points: Number(payload.spendThreshold) || 0,
      reward_rate: Number(payload.earnRate) || 0,
      discount: Number(payload.discount) || 0,
    };
  }

  async function handleSubmit() {
    const result = await save(value);
    if (result.error) {
      toast(result.error, "danger");
      return;
    }
    baseline.current = value;
    toast("Loyalty settings saved.");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Loyalty"
        description="Reward repeat customers with points that can be redeemed for discounts."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Active Members"
          value={formatNumber(stats.members)}
          hint="Enrolled in the program"
          icon={Users}
        />
        <StatCard
          label="Points Outstanding"
          value={formatNumber(stats.points)}
          hint="Owed to members"
          icon={Sparkles}
          tone="info"
        />
        <StatCard
          label="Joined This Month"
          value={formatNumber(stats.joinedThisMonth)}
          hint="New members this month"
          icon={Gift}
          tone="warning"
        />
        <StatCard
          label="Top Tier Members"
          value={formatNumber(stats.topTierMembers)}
          hint="Reached the highest tier"
          icon={Crown}
          tone="primary"
        />
      </div>

      <SettingsForm className="space-y-6" onSubmit={handleSubmit}>
        <Card>
          <CardHeader>
            <CardTitle>Program settings</CardTitle>
            <Badge tone={value.program === "enabled" ? "success" : "neutral"}>
              {value.program === "enabled" ? "Active" : "Disabled"}
            </Badge>
          </CardHeader>
          <CardBody className="space-y-5">
            <p className="text-sm text-muted">
              Define how points are earned and redeemed. Points are awarded on
              the order subtotal and can be redeemed against future orders.
            </p>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Loyalty program">
                <Select
                  value={value.program}
                  onChange={(event) => updateSetting({ program: event.target.value })}
                >
                  <option value="enabled">Enabled</option>
                  <option value="disabled">Disabled</option>
                </Select>
              </Field>
              <Field
                label="Points per SLE spent"
                hint="Points awarded for every Le spent."
              >
                <Input
                  type="number"
                  min="0"
                  step="0.5"
                  value={value.pointsPerSle}
                  onChange={(event) =>
                    updateSetting({ pointsPerSle: Number(event.target.value) })
                  }
                />
              </Field>
              <Field
                label="Redemption rate"
                hint="Points required to redeem 1 SLE off an order."
              >
                <Input
                  type="number"
                  min="1"
                  step="1"
                  value={value.redemptionRate}
                  onChange={(event) =>
                    updateSetting({ redemptionRate: Number(event.target.value) })
                  }
                />
              </Field>
              <Field
                label="Minimum redemption"
                hint="Minimum points needed to redeem a reward."
              >
                <Input
                  type="number"
                  min="0"
                  step="50"
                  value={value.minRedemption}
                  onChange={(event) =>
                    updateSetting({ minRedemption: Number(event.target.value) })
                  }
                />
              </Field>
            </div>
          </CardBody>
          <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-4">
            <p className="text-xs text-muted">
              Tier upgrades happen automatically once spend thresholds are met.
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                type="button"
                onClick={() => {
                  if (baseline.current) setValue(baseline.current);
                }}
              >
                Cancel
              </Button>
              <SaveButton disabled={saving} />
            </div>
          </div>
        </Card>
      </SettingsForm>

      <CrudTable
        initialRows={[]}
        rows={tiers}
        columns={tierColumns}
        fields={tierFields}
        searchKeys={["name", "id"]}
        searchPlaceholder="Search tiers…"
        addLabel="Add tier"
        itemName="tier"
        idPrefix="TIER"
        onCreate={async (payload) => {
          const { error } = await insert({
            ...toFields(payload),
            restaurant_id: restaurantId,
            business_id: activeBusinessId ?? null,
          });
          if (error) toast(error, "danger");
        }}
        onUpdate={async (row, payload) => {
          const { error } = await update(row.id, toFields(payload));
          if (error) toast(error, "danger");
        }}
        onDelete={async (row) => {
          const { error } = await remove(row.id);
          if (error) toast(error, "danger");
        }}
      />
    </div>
  );
}
