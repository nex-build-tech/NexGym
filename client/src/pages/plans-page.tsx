import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Plus,
  CreditCard,
  Clock,
  Dumbbell,
  Users,
  IndianRupee,
  Edit3,
  Power,
  X,
  ArrowRight,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api";
import { formatINR } from "@/lib/format";
import { useAuth } from "@/context/auth-context";

interface MembershipPlan {
  id: string;
  name: string;
  description: string | null;
  duration_days: number;
  price_inr: number;
  gst_percent: number;
  includes_pt: number;
  pt_sessions_count: number;
  is_active: number;
  active_members: number;
}

export function PlansPage() {
  const { session } = useAuth();
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [showInactive, setShowInactive] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<MembershipPlan | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    name: "",
    description: "",
    duration_days: "30",
    price_inr: "2500",
    gst_percent: "18",
    includes_pt: false,
    pt_sessions_count: "0",
  });

  const canEdit = ["super_admin", "owner", "manager"].includes(session?.role ?? "");

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ plans: MembershipPlan[] }>(
        `/api/plans?includeInactive=${showInactive ? "1" : "0"}`
      );
      setPlans(res.plans);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load plans");
    } finally {
      setLoading(false);
    }
  }, [showInactive]);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans, session?.branchId]);

  function openCreate() {
    setEditingPlan(null);
    setForm({
      name: "",
      description: "",
      duration_days: "30",
      price_inr: "2500",
      gst_percent: "18",
      includes_pt: false,
      pt_sessions_count: "0",
    });
    setModalOpen(true);
  }

  function openEdit(plan: MembershipPlan) {
    setEditingPlan(plan);
    setForm({
      name: plan.name,
      description: plan.description ?? "",
      duration_days: String(plan.duration_days),
      price_inr: String(plan.price_inr),
      gst_percent: String(plan.gst_percent),
      includes_pt: Boolean(plan.includes_pt),
      pt_sessions_count: String(plan.pt_sessions_count),
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        description: form.description,
        duration_days: Number(form.duration_days),
        price_inr: Number(form.price_inr),
        gst_percent: Number(form.gst_percent),
        includes_pt: form.includes_pt,
        pt_sessions_count: form.includes_pt ? Number(form.pt_sessions_count) : 0,
      };
      if (editingPlan) {
        await apiFetch(`/api/plans/${editingPlan.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast.success("Plan updated");
      } else {
        await apiFetch("/api/plans", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success("New membership plan created");
      }
      setModalOpen(false);
      await loadPlans();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save plan");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(plan: MembershipPlan) {
    try {
      await apiFetch(`/api/plans/${plan.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !plan.is_active }),
      });
      toast.success(plan.is_active ? "Plan paused" : "Plan activated");
      await loadPlans();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update plan status");
    }
  }

  const basePreview = Number(form.price_inr) || 0;
  const gstPreview = Number(((basePreview * (Number(form.gst_percent) || 0)) / 100).toFixed(2));
  const totalPreview = basePreview + gstPreview;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Plans &amp; Fee Collection
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Configure branch membership tiers, GST splits (CGST/SGST), and PT bundles.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowInactive((p) => !p)}
          >
            {showInactive ? "Hide Paused" : "Show Paused"}
          </Button>
          <Link to="/receipts">
            <Button variant="outline" size="sm">
              <IndianRupee className="h-3.5 w-3.5" />
              Collect Fee
            </Button>
          </Link>
          {canEdit && (
            <Button variant="accent" size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              New Plan
            </Button>
          )}
        </div>
      </div>

      {/* Plans Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="h-56 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : plans.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center space-y-3">
            <CreditCard className="h-10 w-10 text-muted-foreground mx-auto" />
            <div className="font-heading text-lg font-semibold">No membership plans yet</div>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto">
              Create your first membership plan with duration, base fee, and GST rate.
            </p>
            {canEdit && (
              <Button variant="accent" onClick={openCreate}>
                <Plus className="h-4 w-4" /> Create First Plan
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {plans.map((plan) => {
            const base = Number(plan.price_inr);
            const gst = Number(((base * Number(plan.gst_percent)) / 100).toFixed(2));
            const total = base + gst;
            return (
              <Card
                key={plan.id}
                className={`flex flex-col justify-between transition-all ${
                  !plan.is_active ? "opacity-65" : "hover:shadow-md"
                }`}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <CardTitle className="text-lg">{plan.name}</CardTitle>
                      <CardDescription>
                        {plan.description || `${plan.duration_days}-day club access`}
                      </CardDescription>
                    </div>
                    <Badge variant={plan.is_active ? "success" : "secondary"}>
                      {plan.is_active ? "Active" : "Paused"}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="rounded-xl bg-muted/60 border border-border p-3.5">
                    <div className="flex items-baseline justify-between">
                      <span className="font-heading text-2xl font-bold text-foreground tabular-nums">
                        {formatINR(total)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        incl. {plan.gst_percent}% GST
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>Base: {formatINR(base)}</span>
                      <span>
                        CGST {Number(plan.gst_percent) / 2}% + SGST {Number(plan.gst_percent) / 2}%:{" "}
                        {formatINR(gst)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant="outline" className="py-1">
                      <Clock className="h-3 w-3 text-muted-foreground" />
                      {plan.duration_days} Days
                    </Badge>
                    <Badge variant="outline" className="py-1">
                      <Users className="h-3 w-3 text-muted-foreground" />
                      {plan.active_members} Active
                    </Badge>
                    {Boolean(plan.includes_pt) && (
                      <Badge variant="accent" className="py-1">
                        <Dumbbell className="h-3 w-3" />
                        {plan.pt_sessions_count} PT Sessions
                      </Badge>
                    )}
                  </div>

                  <div className="pt-2 border-t border-border flex items-center justify-between gap-2">
                    <Link to={`/receipts?planId=${plan.id}`}>
                      <Button variant="ghost" size="sm" className="px-2">
                        Collect Fee <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>

                    {canEdit && (
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(plan)}
                          title="Edit plan"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void toggleActive(plan)}
                          title={plan.is_active ? "Pause plan" : "Activate plan"}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create / Edit Plan Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setModalOpen(false)}
          />
          <Card className="relative z-10 w-full max-w-lg shadow-2xl">
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <div>
                <CardTitle>{editingPlan ? "Edit Membership Plan" : "Create Membership Plan"}</CardTitle>
                <CardDescription>
                  Configure duration, base fee, and automatic GST breakdown.
                </CardDescription>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>

            <CardContent className="pt-5">
              <form onSubmit={handleSave} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                    Plan Name
                  </label>
                  <Input
                    required
                    placeholder="e.g. Quarterly Strength + Cardio"
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                    Description
                  </label>
                  <Input
                    placeholder="Full floor access, locker & group classes"
                    value={form.description}
                    onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  />
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                      Duration (Days)
                    </label>
                    <Input
                      type="number"
                      min={1}
                      required
                      value={form.duration_days}
                      onChange={(e) => setForm((f) => ({ ...f, duration_days: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                      Base Fee (INR)
                    </label>
                    <Input
                      type="number"
                      min={0}
                      required
                      value={form.price_inr}
                      onChange={(e) => setForm((f) => ({ ...f, price_inr: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                      GST (%)
                    </label>
                    <Input
                      type="number"
                      min={0}
                      max={28}
                      required
                      value={form.gst_percent}
                      onChange={(e) => setForm((f) => ({ ...f, gst_percent: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-muted/60 border border-border p-3 text-xs flex items-center justify-between">
                  <span className="text-muted-foreground">
                    Net Payable (Base {formatINR(basePreview)} + GST {formatINR(gstPreview)})
                  </span>
                  <span className="font-heading text-base font-bold text-foreground">
                    {formatINR(totalPreview)}
                  </span>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-border p-3">
                  <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.includes_pt}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, includes_pt: e.target.checked }))
                      }
                      className="h-4 w-4 rounded accent-primary"
                    />
                    Includes Personal Training (PT) Sessions
                  </label>
                  {form.includes_pt && (
                    <Input
                      type="number"
                      min={1}
                      className="w-24 min-h-[34px] text-xs"
                      placeholder="Sessions"
                      value={form.pt_sessions_count}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, pt_sessions_count: e.target.value }))
                      }
                    />
                  )}
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="accent" disabled={saving}>
                    {saving ? "Saving..." : editingPlan ? "Save Changes" : "Create Plan"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
