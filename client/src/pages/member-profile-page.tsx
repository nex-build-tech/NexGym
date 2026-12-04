import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Snowflake,
  Sun,
  RefreshCw,
  ArrowRightLeft,
  UserX,
  Edit3,
  Phone,
  MapPin,
  Target,
  Calendar,
  Camera,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StatusBadge, type MemberStatus } from "@/components/shared/status-badge";
import { apiFetch } from "@/lib/api";
import { formatINR, formatIST, maskIndianPhone } from "@/lib/format";
import { useAuth } from "@/context/auth-context";

interface MemberDetail {
  id: string;
  member_code: string;
  full_name: string;
  phone: string;
  email: string | null;
  photo_url: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  dob: string | null;
  gender: string | null;
  address: string | null;
  goals: string | null;
  notes: string | null;
  status: MemberStatus;
  branch_id: string;
}

export function MemberProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { branches } = useAuth();
  const [member, setMember] = useState<MemberDetail | null>(null);
  const [subscriptions, setSubscriptions] = useState<Array<Record<string, unknown>>>([]);
  const [payments, setPayments] = useState<Array<Record<string, unknown>>>([]);
  const [plans, setPlans] = useState<Array<{ id: string; name: string; price_inr: number; duration_days: number }>>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [freezeDays, setFreezeDays] = useState(15);
  const [renewPlanId, setRenewPlanId] = useState("");
  const [renewStart, setRenewStart] = useState(new Date().toISOString().slice(0, 10));
  const [targetBranch, setTargetBranch] = useState("");
  const [editForm, setEditForm] = useState({
    full_name: "",
    phone: "",
    emergency_contact_name: "",
    emergency_contact_phone: "",
    address: "",
    goals: "",
  });

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [mRes, pRes] = await Promise.all([
        apiFetch<{ member: MemberDetail; subscriptions: Array<Record<string, unknown>>; payments: Array<Record<string, unknown>> }>(`/api/members/${id}`),
        apiFetch<{ plans: Array<{ id: string; name: string; price_inr: number; duration_days: number }> }>("/api/plans"),
      ]);
      setMember(mRes.member);
      setSubscriptions(mRes.subscriptions);
      setPayments(mRes.payments);
      setPlans(pRes.plans);
      if (pRes.plans[0]) setRenewPlanId(pRes.plans[0].id);
      setTargetBranch(branches.find((b) => b.id !== mRes.member.branch_id)?.id ?? mRes.member.branch_id);
      setEditForm({
        full_name: mRes.member.full_name,
        phone: mRes.member.phone,
        emergency_contact_name: mRes.member.emergency_contact_name ?? "",
        emergency_contact_phone: mRes.member.emergency_contact_phone ?? "",
        address: mRes.member.address ?? "",
        goals: mRes.member.goals ?? "",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load profile");
    } finally {
      setLoading(false);
    }
  }, [id, branches]);

  useEffect(() => {
    void load();
  }, [load]);

  async function runAction(payload: Record<string, unknown>, msg: string) {
    if (!member) return;
    setBusy(true);
    try {
      await apiFetch(`/api/members/${member.id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      toast.success(msg);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !member) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        setBusy(true);
        await apiFetch(`/api/members/${member.id}/photo`, {
          method: "POST",
          body: JSON.stringify({ photo_data_url: String(reader.result || "") }),
        });
        toast.success("Member photo updated");
        await load();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Photo upload failed");
      } finally {
        setBusy(false);
      }
    };
    reader.readAsDataURL(file);
  }

  if (loading) return <div className="text-sm text-[#5B6472]">Loading profile...</div>;
  if (!member) return <div className="text-sm text-[#A11B1B]">Member not found.</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/members">
            <Button variant="outline" size="icon" aria-label="Back">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <label className="relative cursor-pointer group" title="Upload member photo">
            {member.photo_url ? (
              <img
                src={member.photo_url}
                alt={member.full_name}
                className="h-14 w-14 rounded-2xl object-cover border border-[#E3E6EB]"
              />
            ) : (
              <div className="h-14 w-14 rounded-2xl bg-[#0E1116] text-white flex items-center justify-center font-heading font-bold text-lg">
                {member.full_name
                  .split(" ")
                  .slice(0, 2)
                  .map((n) => n[0])
                  .join("")
                  .toUpperCase()}
              </div>
            )}
            <span className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-white border border-[#E3E6EB] flex items-center justify-center shadow-xs group-hover:bg-[#F4F5F7]">
              <Camera className="h-3 w-3 text-[#0E1116]" />
            </span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handlePhotoUpload}
            />
          </label>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-heading text-2xl font-bold">{member.full_name}</h1>
              <StatusBadge status={member.status} />
            </div>
            <p className="text-sm text-[#5B6472] mt-0.5">
              {member.member_code} · {maskIndianPhone(member.phone)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => setEditing(!editing)}>
            <Edit3 className="h-4 w-4" /> Edit
          </Button>
          <Button variant="outline" onClick={() => setRenewOpen(!renewOpen)}>
            <RefreshCw className="h-4 w-4" /> Renew / Upgrade
          </Button>
          {member.status === "frozen" ? (
            <Button variant="outline" disabled={busy} onClick={() => runAction({ action: "unfreeze" }, "Unfrozen")}>
              <Sun className="h-4 w-4" /> Unfreeze
            </Button>
          ) : (
            <Button variant="outline" disabled={busy} onClick={() => runAction({ action: "freeze", days: freezeDays }, `Frozen ${freezeDays}d`)}>
              <Snowflake className="h-4 w-4" /> Freeze ({freezeDays}d)
            </Button>
          )}
          <Button variant="outline" onClick={() => setTransferOpen(!transferOpen)}>
            <ArrowRightLeft className="h-4 w-4" /> Transfer
          </Button>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={() =>
              runAction(
                { action: member.status === "inactive" ? "activate" : "deactivate" },
                member.status === "inactive" ? "Activated" : "Deactivated"
              )
            }
          >
            <UserX className="h-4 w-4" /> {member.status === "inactive" ? "Activate" : "Deactivate"}
          </Button>
        </div>
      </div>

      {renewOpen && (
        <Card>
          <CardHeader><CardTitle className="text-base">Renew / Upgrade Plan</CardTitle></CardHeader>
          <CardContent className="flex flex-col sm:flex-row gap-3 items-end">
            <div className="flex-1 w-full">
              <label className="block text-xs font-medium text-[#5B6472] mb-1">Plan</label>
              <select
                value={renewPlanId}
                onChange={(e) => setRenewPlanId(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#E3E6EB] bg-white px-3 text-sm"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {formatINR(p.price_inr)} ({p.duration_days}d)
                  </option>
                ))}
              </select>
            </div>
            <div className="w-full sm:w-48">
              <label className="block text-xs font-medium text-[#5B6472] mb-1">Start Date</label>
              <Input type="date" value={renewStart} onChange={(e) => setRenewStart(e.target.value)} />
            </div>
            <Button
              disabled={busy}
              onClick={() => {
                void runAction({ action: "renew", plan_id: renewPlanId, start_date: renewStart }, "Plan renewed");
                setRenewOpen(false);
              }}
            >
              Confirm Renewal
            </Button>
          </CardContent>
        </Card>
      )}

      {transferOpen && (
        <Card>
          <CardHeader><CardTitle className="text-base">Transfer Branch</CardTitle></CardHeader>
          <CardContent className="flex flex-col sm:flex-row gap-3 items-end">
            <select
              value={targetBranch}
              onChange={(e) => setTargetBranch(e.target.value)}
              className="min-h-[44px] flex-1 rounded-xl border border-[#E3E6EB] bg-white px-3 text-sm"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <Button
              disabled={busy}
              onClick={() => {
                void runAction({ action: "transfer_branch", target_branch_id: targetBranch }, "Branch transferred");
                setTransferOpen(false);
              }}
            >
              Transfer Now
            </Button>
          </CardContent>
        </Card>
      )}

      {editing && (
        <Card>
          <CardHeader><CardTitle className="text-base">Edit Member</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input placeholder="Full Name" value={editForm.full_name} onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })} />
            <Input placeholder="Phone" value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} />
            <Input placeholder="Emergency Name" value={editForm.emergency_contact_name} onChange={(e) => setEditForm({ ...editForm, emergency_contact_name: e.target.value })} />
            <Input placeholder="Emergency Phone" value={editForm.emergency_contact_phone} onChange={(e) => setEditForm({ ...editForm, emergency_contact_phone: e.target.value })} />
            <Input placeholder="Goals" value={editForm.goals} onChange={(e) => setEditForm({ ...editForm, goals: e.target.value })} />
            <Input placeholder="Address" value={editForm.address} onChange={(e) => setEditForm({ ...editForm, address: e.target.value })} />
            <div className="sm:col-span-2 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
              <Button onClick={() => { void runAction(editForm, "Updated"); setEditing(false); }}>Save</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card>
          <CardHeader><CardTitle className="text-base">Member Details</CardTitle></CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center gap-2 text-[#5B6472]">
              <Phone className="h-4 w-4 shrink-0" />
              <span className="text-[#0E1116]">
                Emergency: {member.emergency_contact_name || "Not set"}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[#5B6472]">
              <Calendar className="h-4 w-4 shrink-0" />
              <span className="text-[#0E1116]">
                Gender: <span className="capitalize">{member.gender ?? "—"}</span>
              </span>
            </div>
            <div className="flex items-center gap-2 text-[#5B6472]">
              <MapPin className="h-4 w-4 shrink-0" />
              <span className="text-[#0E1116]">{member.address ?? "—"}</span>
            </div>
            <div className="flex items-center gap-2 text-[#5B6472]">
              <Target className="h-4 w-4 shrink-0" />
              <span className="text-[#0E1116]">{member.goals ?? "—"}</span>
            </div>
            <div className="pt-2 border-t border-[#E3E6EB]">
              <div className="text-xs font-semibold text-[#5B6472] mb-1">Freeze Days</div>
              <Input type="number" min={1} max={180} value={freezeDays} onChange={(e) => setFreezeDays(Number(e.target.value) || 15)} className="w-24" />
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-base">Plan History</CardTitle></CardHeader>
          <CardContent>
            {subscriptions.length === 0 ? (
              <p className="text-sm text-[#5B6472]">No plans recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {subscriptions.map((sub) => (
                  <div key={String(sub.id)} className="flex items-center justify-between rounded-xl border border-[#E3E6EB] p-3.5">
                    <div>
                      <div className="font-medium text-sm">{String(sub.plan_name)}</div>
                      <div className="text-xs text-[#5B6472]">
                        {formatIST(String(sub.start_date))} → {formatIST(String(sub.end_date))}
                      </div>
                    </div>
                    <div className="text-sm font-semibold">{formatINR(Number(sub.net_payable))}</div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Payment History ({payments.length})</CardTitle></CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <p className="text-sm text-[#5B6472]">No payments recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {payments.map((p) => (
                <div key={String(p.id)} className="flex items-center justify-between rounded-xl border border-[#E3E6EB] p-3">
                  <span className="text-sm font-medium">{formatINR(Number(p.amount))}</span>
                  <span className="text-xs text-[#5B6472]">{formatIST(String(p.paid_at))}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
