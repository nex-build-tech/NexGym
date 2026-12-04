import { useCallback, useEffect, useState } from "react";
import { Building2, Save, Plus, Users, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/auth-context";

interface OrgProfile {
  name: string;
  gstin: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  receipt_prefix: string;
}

interface BranchRow {
  id: string;
  name: string;
  code: string;
  city: string | null;
  receipt_prefix: string;
  is_active: number;
}

interface StaffRow {
  id: string;
  full_name: string;
  email: string;
  role: string;
  branch_name: string | null;
  is_active: number;
}

export function SettingsPage() {
  const { refreshSession } = useAuth();
  const [orgForm, setOrgForm] = useState<OrgProfile>({
    name: "",
    gstin: "",
    phone: "",
    email: "",
    address: "",
    city: "",
    receipt_prefix: "NG",
  });
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [branchModal, setBranchModal] = useState(false);
  const [branchForm, setBranchForm] = useState({ name: "", code: "", city: "", receipt_prefix: "" });
  const [staffModal, setStaffModal] = useState(false);
  const [staffForm, setStaffForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    role: "manager",
    branch_id: "",
  });

  const loadSettings = useCallback(async () => {
    try {
      const res = await apiFetch<{
        organization: OrgProfile | null;
        branches: BranchRow[];
        staff: StaffRow[];
      }>("/api/settings");
      if (res.organization) {
        setOrgForm({
          name: res.organization.name ?? "",
          gstin: res.organization.gstin ?? "",
          phone: res.organization.phone ?? "",
          email: res.organization.email ?? "",
          address: res.organization.address ?? "",
          city: res.organization.city ?? "",
          receipt_prefix: res.organization.receipt_prefix ?? "NG",
        });
      }
      setBranches(res.branches);
      setStaff(res.staff);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load settings");
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  async function handleSaveOrg(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/settings/org", {
        method: "PATCH",
        body: JSON.stringify(orgForm),
      });
      await refreshSession();
      toast.success("Gym profile updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update profile");
    } finally {
      setSaving(false);
    }
  }

  async function handleAddBranch(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/settings/branches", {
        method: "POST",
        body: JSON.stringify(branchForm),
      });
      toast.success("New branch added");
      setBranchModal(false);
      setBranchForm({ name: "", code: "", city: "", receipt_prefix: "" });
      await Promise.all([loadSettings(), refreshSession()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add branch");
    }
  }

  async function handleAddStaff(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/settings/staff", {
        method: "POST",
        body: JSON.stringify(staffForm),
      });
      toast.success(`Added ${staffForm.role.replace("_", " ")} account`);
      setStaffModal(false);
      setStaffForm({
        full_name: "",
        email: "",
        phone: "",
        password: "",
        role: "manager",
        branch_id: branches[0]?.id ?? "",
      });
      await loadSettings();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add staff user");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          Gym Settings
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Configure your club identity, GSTIN, branch locations, and staff access roles.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Organization Profile */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Building2 className="h-4 w-4" />
              Club Profile &amp; GST Billing
            </CardTitle>
            <CardDescription>Printed on all member tax invoices and GST receipts</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveOrg} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Club / Gym Name</label>
                  <Input
                    required
                    value={orgForm.name}
                    onChange={(e) => setOrgForm((f) => ({ ...f, name: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">GSTIN</label>
                  <Input
                    placeholder="27AABCP4821M1Z5"
                    value={orgForm.gstin ?? ""}
                    onChange={(e) => setOrgForm((f) => ({ ...f, gstin: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Support Email</label>
                  <Input
                    type="email"
                    value={orgForm.email ?? ""}
                    onChange={(e) => setOrgForm((f) => ({ ...f, email: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Phone</label>
                  <Input
                    value={orgForm.phone ?? ""}
                    onChange={(e) => setOrgForm((f) => ({ ...f, phone: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Address</label>
                  <Input
                    value={orgForm.address ?? ""}
                    onChange={(e) => setOrgForm((f) => ({ ...f, address: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">City</label>
                  <Input
                    value={orgForm.city ?? ""}
                    onChange={(e) => setOrgForm((f) => ({ ...f, city: e.target.value }))}
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button type="submit" variant="accent" disabled={saving}>
                  <Save className="h-4 w-4" />
                  {saving ? "Saving..." : "Save Club Profile"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Branches */}
        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Branches</CardTitle>
              <CardDescription>Active gym locations under this tenant</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => setBranchModal(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add Branch
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {branches.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-xl border border-border p-3"
              >
                <div>
                  <div className="text-sm font-semibold">{b.name}</div>
                  <div className="text-xs text-muted-foreground">
                    Code: {b.code} · Prefix: {b.receipt_prefix}
                  </div>
                </div>
                <Badge variant={b.is_active ? "success" : "secondary"}>
                  {b.is_active ? "Active" : "Inactive"}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Staff Roles */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4" />
              Staff &amp; Role-Based Access
            </CardTitle>
            <CardDescription>Add Manager, Front Desk, and Trainer logins for your club</CardDescription>
          </div>
          <Button
            variant="accent"
            size="sm"
            onClick={() => {
              setStaffForm((f) => ({ ...f, branch_id: f.branch_id || branches[0]?.id || "" }));
              setStaffModal(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add Staff User
          </Button>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="py-3 px-4">Staff Member</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {staff.map((s) => (
                <tr key={s.id}>
                  <td className="py-3 px-4 font-medium">{s.full_name}</td>
                  <td className="py-3 px-4 text-muted-foreground">{s.email}</td>
                  <td className="py-3 px-4 text-muted-foreground">{s.branch_name ?? "All Branches"}</td>
                  <td className="py-3 px-4">
                    <Badge variant="secondary" className="capitalize">
                      <ShieldCheck className="h-3 w-3 text-emerald-500" />
                      {s.role.replace("_", " ")}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {staffModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setStaffModal(false)} />
          <Card className="relative z-10 w-full max-w-md shadow-2xl">
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <div>
                <CardTitle>Add Staff User</CardTitle>
                <CardDescription>Create login credentials for Manager, Front Desk, or Trainer</CardDescription>
              </div>
              <button type="button" onClick={() => setStaffModal(false)} className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-muted cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="pt-5">
              <form onSubmit={handleAddStaff} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Full Name</label>
                    <Input
                      required
                      placeholder="e.g. Amit Kulkarni"
                      value={staffForm.full_name}
                      onChange={(e) => setStaffForm((f) => ({ ...f, full_name: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Mobile</label>
                    <Input
                      required
                      placeholder="9820411223"
                      value={staffForm.phone}
                      onChange={(e) => setStaffForm((f) => ({ ...f, phone: e.target.value }))}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Work Email</label>
                  <Input
                    type="email"
                    required
                    placeholder="staff@powerhousefitness.in"
                    value={staffForm.email}
                    onChange={(e) => setStaffForm((f) => ({ ...f, email: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Password</label>
                  <Input
                    type="password"
                    required
                    minLength={4}
                    placeholder="Minimum 4 characters"
                    value={staffForm.password}
                    onChange={(e) => setStaffForm((f) => ({ ...f, password: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Role</label>
                    <select
                      value={staffForm.role}
                      onChange={(e) => setStaffForm((f) => ({ ...f, role: e.target.value }))}
                      className="w-full min-h-[42px] rounded-xl border border-input bg-card px-3 text-sm text-foreground"
                    >
                      <option value="manager">Manager</option>
                      <option value="front_desk">Front Desk</option>
                      <option value="trainer">Trainer</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Branch</label>
                    <select
                      value={staffForm.branch_id}
                      onChange={(e) => setStaffForm((f) => ({ ...f, branch_id: e.target.value }))}
                      className="w-full min-h-[42px] rounded-xl border border-input bg-card px-3 text-sm text-foreground"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setStaffModal(false)}>Cancel</Button>
                  <Button type="submit" variant="accent">Create Staff User</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {branchModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setBranchModal(false)} />
          <Card className="relative z-10 w-full max-w-md shadow-2xl">
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <CardTitle>Add New Branch</CardTitle>
              <button type="button" onClick={() => setBranchModal(false)} className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-muted cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="pt-5">
              <form onSubmit={handleAddBranch} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Branch Name</label>
                  <Input
                    required
                    placeholder="e.g. Bandra West"
                    value={branchForm.name}
                    onChange={(e) => setBranchForm((f) => ({ ...f, name: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Branch Code</label>
                    <Input
                      required
                      placeholder="BND"
                      value={branchForm.code}
                      onChange={(e) => setBranchForm((f) => ({ ...f, code: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Receipt Prefix</label>
                    <Input
                      placeholder="PHB"
                      value={branchForm.receipt_prefix}
                      onChange={(e) => setBranchForm((f) => ({ ...f, receipt_prefix: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setBranchModal(false)}>Cancel</Button>
                  <Button type="submit" variant="accent">Create Branch</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
