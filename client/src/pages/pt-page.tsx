import { useCallback, useEffect, useState } from "react";
import { Dumbbell, Plus, CheckCircle, Award, UserPlus, Clock, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { apiFetch } from "@/lib/api";
import { formatINR, formatIST } from "@/lib/format";
import { useAuth } from "@/context/auth-context";

interface TrainerRow {
  id: string;
  full_name: string;
  phone: string;
  specialization: string | null;
  commission_type: string;
  commission_value: number;
}

interface PtPackage {
  id: string;
  name: string;
  sessions_count: number;
  validity_days: number;
  fee_inr: number;
}

interface PtEnrollment {
  id: string;
  sessions_total: number;
  sessions_used: number;
  fee_paid: number;
  end_date: string;
  status: string;
  member_name: string;
  member_code: string;
  trainer_name: string;
  package_name: string;
}

interface PtSessionLog {
  id: string;
  scheduled_at: string;
  completed_at: string | null;
  status: string;
  notes: string | null;
  member_name: string;
  member_code: string;
  trainer_name: string;
}

interface PayoutRow {
  id: string;
  month_key: string;
  total_sessions: number;
  gross_pt_fee: number;
  commission_amount: number;
  status: string;
  trainer_name: string;
}

interface MemberOption {
  id: string;
  full_name: string;
  member_code: string;
}

export function PtPage() {
  const { session } = useAuth();
  const isTrainer = session?.role === "trainer";
  const canManageTrainers = ["super_admin", "owner", "manager"].includes(session?.role ?? "");

  const [trainers, setTrainers] = useState<TrainerRow[]>([]);
  const [packages, setPackages] = useState<PtPackage[]>([]);
  const [enrollments, setEnrollments] = useState<PtEnrollment[]>([]);
  const [sessions, setSessions] = useState<PtSessionLog[]>([]);
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [enrollModalOpen, setEnrollModalOpen] = useState(false);
  const [trainerModalOpen, setTrainerModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    member_id: "",
    trainer_id: "",
    package_id: "",
  });

  const [trainerForm, setTrainerForm] = useState({
    full_name: "",
    phone: "",
    email: "",
    password: "",
    specialization: "Strength & Conditioning",
    commission_type: "percentage",
    commission_value: "40",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ptRes, mRes] = await Promise.all([
        apiFetch<{
          trainers: TrainerRow[];
          packages: PtPackage[];
          enrollments: PtEnrollment[];
          payouts: PayoutRow[];
          sessions: PtSessionLog[];
        }>("/api/pt"),
        isTrainer
          ? Promise.resolve({ members: [] })
          : apiFetch<{ members: MemberOption[] }>("/api/members").catch(() => ({ members: [] })),
      ]);
      setTrainers(ptRes.trainers);
      setPackages(ptRes.packages);
      setEnrollments(ptRes.enrollments);
      setPayouts(ptRes.payouts);
      setSessions(ptRes.sessions);
      setMembers(mRes.members);
      setForm((f) => ({
        ...f,
        trainer_id: f.trainer_id || ptRes.trainers[0]?.id || "",
        package_id: f.package_id || ptRes.packages[0]?.id || "",
      }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load PT data");
    } finally {
      setLoading(false);
    }
  }, [isTrainer]);

  useEffect(() => {
    void loadData();
  }, [loadData, session?.branchId]);

  async function handleEnroll(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/pt/enroll", {
        method: "POST",
        body: JSON.stringify(form),
      });
      toast.success("Member enrolled in Personal Training");
      setEnrollModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to enroll");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddTrainer(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/pt/trainers", {
        method: "POST",
        body: JSON.stringify({
          ...trainerForm,
          commission_value: Number(trainerForm.commission_value),
        }),
      });
      toast.success("Trainer added");
      setTrainerModalOpen(false);
      setTrainerForm({
        full_name: "",
        phone: "",
        email: "",
        password: "",
        specialization: "Strength & Conditioning",
        commission_type: "percentage",
        commission_value: "40",
      });
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add trainer");
    } finally {
      setSaving(false);
    }
  }

  async function logSession(id: string) {
    try {
      await apiFetch(`/api/pt/enrollments/${id}/log-session`, { method: "POST" });
      toast.success("PT session logged");
      await loadData();
    } catch {
      toast.error("Failed to log session");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {isTrainer ? "My PT Members & Session Logs" : "PT & Trainer Commissions"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {isTrainer
              ? "View your assigned PT clients, log completed workouts, and track your commissions."
              : "Manage trainers, personal training packages, session progress, and monthly payouts."}
          </p>
        </div>

        {!isTrainer && (
          <div className="flex items-center gap-2.5">
            {canManageTrainers && (
              <Button variant="outline" size="sm" onClick={() => setTrainerModalOpen(true)}>
                <UserPlus className="h-4 w-4" />
                Add Trainer
              </Button>
            )}
            <Button variant="accent" size="sm" onClick={() => setEnrollModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Assign PT Package
            </Button>
          </div>
        )}
      </div>

      {/* Trainers Directory */}
      <div className="space-y-3">
        <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {isTrainer ? "My Trainer Profile" : "Branch Trainers"}
        </div>
        {trainers.length === 0 ? (
          <Card>
            <CardContent className="p-6 text-sm text-muted-foreground">
              No trainers configured for this branch yet.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {trainers.map((t) => (
              <Card key={t.id}>
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                      <Dumbbell className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">{t.full_name}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {t.specialization ?? "Personal Trainer"} · {t.phone}
                      </div>
                    </div>
                  </div>
                  <Badge variant="accent" className="shrink-0">
                    {t.commission_type === "percentage"
                      ? `${t.commission_value}% share`
                      : `${formatINR(t.commission_value)}/sess`}
                  </Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Active PT Enrollments */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {isTrainer ? "My Assigned PT Members" : "Active PT Enrollments"}
          </CardTitle>
          <CardDescription>Track remaining sessions and log completed workouts</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="py-3 px-4">Member</th>
                <th className="py-3 px-4">Trainer &amp; Package</th>
                <th className="py-3 px-4">Sessions</th>
                <th className="py-3 px-4">Valid Until</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Loading...</td></tr>
              ) : enrollments.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-muted-foreground">No PT enrollments found.</td></tr>
              ) : (
                enrollments.map((e) => {
                  const pct = Math.round((e.sessions_used / Math.max(1, e.sessions_total)) * 100);
                  return (
                    <tr key={e.id} className="hover:bg-muted/30">
                      <td className="py-3 px-4">
                        <div className="font-medium">{e.member_name}</div>
                        <div className="text-xs text-muted-foreground">{e.member_code}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium">{e.trainer_name}</div>
                        <div className="text-xs text-muted-foreground">{e.package_name}</div>
                      </td>
                      <td className="py-3 px-4 min-w-[160px]">
                        <div className="text-xs font-medium mb-1 tabular-nums">
                          {e.sessions_used} / {e.sessions_total} used
                        </div>
                        <Progress value={pct} />
                      </td>
                      <td className="py-3 px-4 text-xs text-muted-foreground">
                        {formatIST(e.end_date)}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant={e.status === "active" ? "success" : "secondary"} className="capitalize">
                          {e.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {e.status === "active" && (
                          <Button variant="outline" size="sm" onClick={() => void logSession(e.id)}>
                            <CheckCircle className="h-3.5 w-3.5" />
                            Log Session
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* PT Session Logs & Commission Payouts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Clock className="h-4 w-4" />
              PT Session Logs
            </CardTitle>
            <CardDescription>Recent completed training sessions</CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto max-h-[340px]">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4">Trainer</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sessions.length === 0 ? (
                  <tr><td colSpan={4} className="py-8 text-center text-muted-foreground">No sessions logged yet.</td></tr>
                ) : (
                  sessions.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-xs">{s.member_name}</div>
                        <div className="text-[11px] text-muted-foreground">{s.member_code}</div>
                      </td>
                      <td className="py-2.5 px-4 text-xs">{s.trainer_name}</td>
                      <td className="py-2.5 px-4 text-xs text-muted-foreground">
                        {formatIST(s.completed_at ?? s.scheduled_at, "dd MMM, hh:mm a")}
                      </td>
                      <td className="py-2.5 px-4">
                        <Badge variant="success" className="text-[10px] capitalize">{s.status}</Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-4 w-4" />
              Trainer Commission Payouts
            </CardTitle>
            <CardDescription>Monthly earnings &amp; payout status</CardDescription>
          </CardHeader>
          <CardContent className="p-0 overflow-x-auto max-h-[340px]">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-4">Month</th>
                  <th className="py-3 px-4">Trainer</th>
                  <th className="py-3 px-4">Sessions</th>
                  <th className="py-3 px-4">Commission</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payouts.length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-muted-foreground">No payout records yet.</td></tr>
                ) : (
                  payouts.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 font-medium text-xs">{p.month_key}</td>
                      <td className="py-2.5 px-4 text-xs">{p.trainer_name}</td>
                      <td className="py-2.5 px-4 tabular-nums text-xs">{p.total_sessions}</td>
                      <td className="py-2.5 px-4 font-semibold tabular-nums text-xs">{formatINR(p.commission_amount)}</td>
                      <td className="py-2.5 px-4">
                        <Badge variant={p.status === "paid" ? "success" : "warning"} className="text-[10px] capitalize">
                          {p.status}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      {/* Assign PT Modal */}
      {enrollModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setEnrollModalOpen(false)} />
          <Card className="relative z-10 w-full max-w-md shadow-2xl">
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <CardTitle>Assign Personal Training</CardTitle>
              <button type="button" onClick={() => setEnrollModalOpen(false)} className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-muted cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="pt-5">
              <form onSubmit={handleEnroll} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Member</label>
                  <select
                    required
                    value={form.member_id}
                    onChange={(e) => setForm((f) => ({ ...f, member_id: e.target.value }))}
                    className="w-full min-h-[42px] rounded-xl border border-input bg-card px-3 text-sm text-foreground"
                  >
                    <option value="">Select member...</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>{m.full_name} ({m.member_code})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Trainer</label>
                  <select
                    required
                    value={form.trainer_id}
                    onChange={(e) => setForm((f) => ({ ...f, trainer_id: e.target.value }))}
                    className="w-full min-h-[42px] rounded-xl border border-input bg-card px-3 text-sm text-foreground"
                  >
                    {trainers.map((t) => (
                      <option key={t.id} value={t.id}>{t.full_name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">PT Package</label>
                  <select
                    required
                    value={form.package_id}
                    onChange={(e) => setForm((f) => ({ ...f, package_id: e.target.value }))}
                    className="w-full min-h-[42px] rounded-xl border border-input bg-card px-3 text-sm text-foreground"
                  >
                    {packages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sessions_count} sessions · {formatINR(p.fee_inr)})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setEnrollModalOpen(false)}>Cancel</Button>
                  <Button type="submit" variant="accent" disabled={saving}>
                    {saving ? "Enrolling..." : "Enroll Member"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Add Trainer Modal */}
      {trainerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setTrainerModalOpen(false)} />
          <Card className="relative z-10 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto">
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <div>
                <CardTitle>Add Trainer</CardTitle>
                <CardDescription>Create a trainer profile &amp; optional portal login</CardDescription>
              </div>
              <button type="button" onClick={() => setTrainerModalOpen(false)} className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-muted cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="pt-5">
              <form onSubmit={handleAddTrainer} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Full Name</label>
                    <Input
                      required
                      placeholder="e.g. Kabir Sharma"
                      value={trainerForm.full_name}
                      onChange={(e) => setTrainerForm((f) => ({ ...f, full_name: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Mobile</label>
                    <Input
                      required
                      placeholder="9820455112"
                      value={trainerForm.phone}
                      onChange={(e) => setTrainerForm((f) => ({ ...f, phone: e.target.value }))}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Specialization</label>
                  <Input
                    value={trainerForm.specialization}
                    onChange={(e) => setTrainerForm((f) => ({ ...f, specialization: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Commission Type</label>
                    <select
                      value={trainerForm.commission_type}
                      onChange={(e) => setTrainerForm((f) => ({ ...f, commission_type: e.target.value }))}
                      className="w-full min-h-[42px] rounded-xl border border-input bg-card px-3 text-sm text-foreground"
                    >
                      <option value="percentage">Percentage (%)</option>
                      <option value="fixed_per_session">Fixed / Session (INR)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Commission Value</label>
                    <Input
                      type="number"
                      min={0}
                      required
                      value={trainerForm.commission_value}
                      onChange={(e) => setTrainerForm((f) => ({ ...f, commission_value: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="rounded-xl bg-muted/50 border border-border p-3 space-y-3">
                  <div className="text-xs font-semibold text-foreground">
                    Portal Login Credentials <span className="font-normal text-muted-foreground">(optional)</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      type="email"
                      placeholder="trainer@gym.in"
                      value={trainerForm.email}
                      onChange={(e) => setTrainerForm((f) => ({ ...f, email: e.target.value }))}
                    />
                    <Input
                      type="password"
                      placeholder="Password"
                      value={trainerForm.password}
                      onChange={(e) => setTrainerForm((f) => ({ ...f, password: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setTrainerModalOpen(false)}>Cancel</Button>
                  <Button type="submit" variant="accent" disabled={saving}>
                    {saving ? "Saving..." : "Add Trainer"}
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
