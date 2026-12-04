import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, UserCheck, Phone, Calendar, ArrowRight, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api";
import { formatIST } from "@/lib/format";
import { useAuth } from "@/context/auth-context";

type LeadStage = "new" | "trial" | "followup" | "joined" | "lost";

interface LeadRow {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  source: string;
  interest: string | null;
  stage: LeadStage;
  next_followup_at: string | null;
  converted_member_id: string | null;
  trial_days: number | null;
  trial_end_date: string | null;
}

const STAGES: { key: LeadStage; label: string; color: string }[] = [
  { key: "new", label: "New Enquiry", color: "bg-sky-500" },
  { key: "trial", label: "Trial Pass", color: "bg-amber-500" },
  { key: "followup", label: "Follow-up", color: "bg-violet-500" },
  { key: "joined", label: "Joined", color: "bg-emerald-500" },
  { key: "lost", label: "Lost", color: "bg-slate-400" },
];

export function LeadsPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    source: "walk_in",
    interest: "Fat loss & conditioning",
    trial_days: "0",
    notes: "",
  });

  const loadLeads = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ leads: LeadRow[] }>("/api/leads");
      setLeads(res.leads);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load leads");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads, session?.branchId]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/leads", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          trial_days: Number(form.trial_days) || 0,
        }),
      });
      toast.success("Lead added to pipeline");
      setModalOpen(false);
      setForm({
        full_name: "",
        phone: "",
        source: "walk_in",
        interest: "Fat loss & conditioning",
        trial_days: "0",
        notes: "",
      });
      await loadLeads();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add lead");
    } finally {
      setSaving(false);
    }
  }

  async function moveStage(leadId: string, stage: LeadStage) {
    setLeads((prev) => prev.map((l) => (l.id === leadId ? { ...l, stage } : l)));
    try {
      await apiFetch(`/api/leads/${leadId}/stage`, {
        method: "PATCH",
        body: JSON.stringify({ stage }),
      });
    } catch {
      toast.error("Failed to update stage");
      await loadLeads();
    }
  }

  async function convertToMember(lead: LeadRow) {
    try {
      const res = await apiFetch<{ memberId: string }>(`/api/leads/${lead.id}/convert`, {
        method: "POST",
      });
      toast.success(`${lead.full_name} converted to active member`);
      navigate(`/members/${res.memberId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Conversion failed");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Leads &amp; Trials Pipeline
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage walk-ins, Instagram enquiries, 1/3/7-day trial passes, and 1-click member conversion.
          </p>
        </div>

        <Button variant="accent" size="sm" onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          New Lead / Trial
        </Button>
      </div>

      {/* Kanban Board */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {STAGES.map((col) => {
          const colLeads = leads.filter((l) => l.stage === col.key);
          return (
            <div
              key={col.key}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const leadId = e.dataTransfer.getData("text/plain");
                if (leadId) void moveStage(leadId, col.key);
              }}
              className="rounded-2xl border border-border bg-muted/30 p-3 flex flex-col min-h-[420px]"
            >
              <div className="flex items-center justify-between px-1 pb-3 mb-2 border-b border-border">
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${col.color}`} />
                  <span className="font-heading text-sm font-semibold">{col.label}</span>
                </div>
                <Badge variant="secondary" className="text-[11px]">
                  {colLeads.length}
                </Badge>
              </div>

              <div className="space-y-2.5 flex-1">
                {loading ? (
                  <div className="text-xs text-muted-foreground p-3">Loading...</div>
                ) : colLeads.length === 0 ? (
                  <div className="text-xs text-muted-foreground text-center py-8">
                    Drop leads here
                  </div>
                ) : (
                  colLeads.map((lead) => (
                    <Card
                      key={lead.id}
                      draggable
                      onDragStart={(e) => e.dataTransfer.setData("text/plain", lead.id)}
                      className="cursor-grab active:cursor-grabbing hover:shadow-md transition-shadow"
                    >
                      <CardContent className="p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-foreground truncate">
                              {lead.full_name}
                            </div>
                            <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                              <Phone className="h-3 w-3" /> {lead.phone}
                            </div>
                          </div>
                          <Badge variant="outline" className="text-[10px] uppercase shrink-0">
                            {lead.source.replace("_", " ")}
                          </Badge>
                        </div>

                        {lead.interest && (
                          <div className="text-xs text-muted-foreground truncate">
                            {lead.interest}
                          </div>
                        )}

                        {lead.trial_days ? (
                          <Badge variant="warning" className="text-[10px]">
                            {lead.trial_days}d Trial · Ends{" "}
                            {lead.trial_end_date ? formatIST(lead.trial_end_date) : ""}
                          </Badge>
                        ) : lead.next_followup_at ? (
                          <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                            <Calendar className="h-3 w-3" />
                            Follow-up: {formatIST(lead.next_followup_at)}
                          </div>
                        ) : null}

                        <div className="pt-2 border-t border-border flex items-center justify-between gap-1.5">
                          <select
                            aria-label="Move stage"
                            value={lead.stage}
                            onChange={(e) => void moveStage(lead.id, e.target.value as LeadStage)}
                            className="text-[11px] bg-muted border border-border rounded-lg px-2 py-1 text-foreground cursor-pointer"
                          >
                            {STAGES.map((s) => (
                              <option key={s.key} value={s.key}>
                                {s.label}
                              </option>
                            ))}
                          </select>

                          {!lead.converted_member_id && lead.stage !== "lost" && (
                            <Button
                              variant="accent"
                              size="sm"
                              className="min-h-[28px] px-2 text-[11px]"
                              onClick={() => void convertToMember(lead)}
                            >
                              <UserCheck className="h-3 w-3" />
                              Convert
                            </Button>
                          )}
                          {lead.converted_member_id && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="min-h-[28px] px-2 text-[11px]"
                              onClick={() => navigate(`/members/${lead.converted_member_id}`)}
                            >
                              Profile <ArrowRight className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Lead Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setModalOpen(false)} />
          <Card className="relative z-10 w-full max-w-md shadow-2xl">
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <div>
                <CardTitle>Add Lead / Issue Trial Pass</CardTitle>
                <CardDescription>Capture enquiry details and optional 1/3/7-day trial.</CardDescription>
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
              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Full Name</label>
                  <Input
                    required
                    placeholder="e.g. Rohan Deshmukh"
                    value={form.full_name}
                    onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Mobile</label>
                    <Input
                      required
                      placeholder="9820411223"
                      value={form.phone}
                      onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Source</label>
                    <select
                      value={form.source}
                      onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
                      className="w-full min-h-[42px] rounded-xl border border-input bg-card px-3 text-sm text-foreground"
                    >
                      <option value="walk_in">Walk-in</option>
                      <option value="instagram">Instagram</option>
                      <option value="google">Google</option>
                      <option value="referral">Referral</option>
                      <option value="flyer">Flyer</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Goal / Interest</label>
                    <Input
                      value={form.interest}
                      onChange={(e) => setForm((f) => ({ ...f, interest: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Trial Pass</label>
                    <select
                      value={form.trial_days}
                      onChange={(e) => setForm((f) => ({ ...f, trial_days: e.target.value }))}
                      className="w-full min-h-[42px] rounded-xl border border-input bg-card px-3 text-sm text-foreground"
                    >
                      <option value="0">No Trial (Enquiry)</option>
                      <option value="1">1-Day Trial Pass</option>
                      <option value="3">3-Day Trial Pass</option>
                      <option value="7">7-Day Trial Pass</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
                  <Button type="submit" variant="accent" disabled={saving}>
                    {saving ? "Saving..." : "Save Lead"}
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
