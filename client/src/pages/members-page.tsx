import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
} from "@tanstack/react-table";
import { Plus, Search, Upload, UserPlus, X, ChevronRight, Camera } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { StatusBadge, type MemberStatus } from "@/components/shared/status-badge";
import { apiFetch } from "@/lib/api";
import { formatINR, formatIST, maskIndianPhone } from "@/lib/format";
import { useAuth } from "@/context/auth-context";

interface MemberRow {
  id: string;
  member_code: string;
  full_name: string;
  phone: string;
  email: string | null;
  photo_url: string | null;
  status: MemberStatus;
  plan_name: string | null;
  end_date: string | null;
  balance_due: number;
}

interface PlanOption {
  id: string;
  name: string;
  price_inr: number;
  duration_days: number;
}

const STATUS_FILTERS: { value: "all" | MemberStatus; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "expiring", label: "Expiring" },
  { value: "expired", label: "Expired" },
  { value: "frozen", label: "Frozen" },
];

export function MembersPage() {
  const { session } = useAuth();
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | MemberStatus>("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    gender: "male",
    plan_id: "",
    start_date: new Date().toISOString().slice(0, 10),
    goals: "",
    photo_data_url: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [mRes, pRes] = await Promise.all([
        apiFetch<{ members: MemberRow[] }>("/api/members"),
        apiFetch<{ plans: PlanOption[] }>("/api/plans"),
      ]);
      setMembers(mRes.members);
      setPlans(pRes.plans);
      if (pRes.plans[0] && !form.plan_id) {
        setForm((prev) => ({ ...prev, plan_id: pRes.plans[0].id }));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load members");
    } finally {
      setLoading(false);
    }
  }, [session?.branchId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredData = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.full_name.toLowerCase().includes(q) ||
        m.phone.includes(q) ||
        (m.member_code ?? "").toLowerCase().includes(q)
      );
    });
  }, [members, search, statusFilter]);

  const columns = useMemo<ColumnDef<MemberRow>[]>(
    () => [
      {
        accessorKey: "full_name",
        header: "Member",
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            {row.original.photo_url ? (
              <img
                src={row.original.photo_url}
                alt={row.original.full_name}
                className="h-9 w-9 rounded-full object-cover border border-[#E3E6EB]"
              />
            ) : (
              <div className="h-9 w-9 rounded-full bg-[#F4F5F7] border border-[#E3E6EB] flex items-center justify-center text-xs font-bold text-[#0E1116]">
                {row.original.full_name
                  .split(" ")
                  .slice(0, 2)
                  .map((n) => n[0])
                  .join("")
                  .toUpperCase()}
              </div>
            )}
            <div>
              <div className="font-medium text-[#0E1116]">{row.original.full_name}</div>
              <div className="text-xs text-[#5B6472]">{row.original.member_code}</div>
            </div>
          </div>
        ),
      },
      {
        accessorKey: "phone",
        header: "Mobile",
        cell: ({ row }) => (
          <span className="text-sm font-mono">{maskIndianPhone(row.original.phone)}</span>
        ),
      },
      {
        accessorKey: "plan_name",
        header: "Current Plan",
        cell: ({ row }) => (
          <span className="text-sm">{row.original.plan_name ?? "No active plan"}</span>
        ),
      },
      {
        accessorKey: "end_date",
        header: "Expiry",
        cell: ({ row }) => (
          <span className="text-sm text-[#5B6472]">
            {row.original.end_date ? formatIST(row.original.end_date) : "—"}
          </span>
        ),
      },
      {
        accessorKey: "balance_due",
        header: "Balance Due",
        cell: ({ row }) => (
          <span
            className={`text-sm font-medium ${
              Number(row.original.balance_due) > 0 ? "text-[#A11B1B]" : "text-[#5B6472]"
            }`}
          >
            {formatINR(Number(row.original.balance_due ?? 0))}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <Link
            to={`/members/${row.original.id}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E1116] hover:underline min-h-[36px] px-2"
          >
            Profile <ChevronRight className="h-3.5 w-3.5" />
          </Link>
        ),
      },
    ],
    []
  );

  const table = useReactTable({
    data: filteredData,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = await apiFetch<{ id: string; member_code: string }>("/api/members", {
        method: "POST",
        body: JSON.stringify(form),
      });
      toast.success(`Added ${form.full_name} (${data.member_code})`);
      setModalOpen(false);
      setForm({
        full_name: "",
        phone: "",
        gender: "male",
        plan_id: plans[0]?.id ?? "",
        start_date: new Date().toISOString().slice(0, 10),
        goals: "",
        photo_data_url: "",
      });
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not add member");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#0E1116]">Members</h1>
          <p className="text-sm text-[#5B6472] mt-1">
            {filteredData.length} members in current branch
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/members/import">
            <Button variant="outline">
              <Upload className="h-4 w-4" /> Bulk Import (.xlsx/.csv)
            </Button>
          </Link>
          <Button onClick={() => setModalOpen(true)}>
            <UserPlus className="h-4 w-4" /> Add Member
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                  statusFilter === f.value
                    ? "bg-[#0E1116] text-white"
                    : "bg-[#F4F5F7] text-[#5B6472] hover:text-[#0E1116]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="h-4 w-4 text-[#5B6472] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Search name, phone, code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="border-b border-[#E3E6EB] bg-[#F4F5F7]/60">
                  {hg.headers.map((header) => (
                    <th
                      key={header.id}
                      className="px-4 py-3.5 text-xs font-semibold uppercase tracking-wider text-[#5B6472]"
                    >
                      {flexRender(header.column.columnDef.header, header.getContext())}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-[#E3E6EB]">
              {loading ? (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-12 text-center text-sm text-[#5B6472]">
                    Loading members...
                  </td>
                </tr>
              ) : table.getRowModel().rows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="px-4 py-12 text-center text-sm text-[#5B6472]">
                    No members found. Click <strong>Add Member</strong> or <strong>Bulk Import</strong>.
                  </td>
                </tr>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F4F5F7]/60 transition-colors">
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className="px-4 py-3.5">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E3E6EB] p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-heading text-xl font-bold">Add New Member</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#F4F5F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="flex items-center gap-4">
                {form.photo_data_url ? (
                  <img
                    src={form.photo_data_url}
                    alt="Preview"
                    className="h-16 w-16 rounded-2xl object-cover border border-[#E3E6EB]"
                  />
                ) : (
                  <div className="h-16 w-16 rounded-2xl bg-[#F4F5F7] border border-[#E3E6EB] flex items-center justify-center text-[#5B6472]">
                    <Camera className="h-6 w-6" />
                  </div>
                )}
                <label className="inline-flex items-center gap-2 rounded-xl border border-[#E3E6EB] px-3.5 py-2 text-xs font-semibold cursor-pointer hover:bg-[#F4F5F7] min-h-[40px]">
                  <Upload className="h-3.5 w-3.5" />
                  {form.photo_data_url ? "Change Photo" : "Upload Member Photo"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        setForm((prev) => ({
                          ...prev,
                          photo_data_url: String(reader.result || ""),
                        }));
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5B6472] mb-1">
                  Full Name *
                </label>
                <Input
                  required
                  placeholder="e.g. Rohan Deshmukh"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B6472] mb-1">
                    Mobile Number (+91) *
                  </label>
                  <Input
                    required
                    placeholder="9820412345"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B6472] mb-1">
                    Gender
                  </label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-[#E3E6EB] bg-white px-3 text-sm"
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#5B6472] mb-1">
                    Membership Plan
                  </label>
                  <select
                    value={form.plan_id}
                    onChange={(e) => setForm({ ...form, plan_id: e.target.value })}
                    className="min-h-[44px] w-full rounded-xl border border-[#E3E6EB] bg-white px-3 text-sm"
                  >
                    <option value="">Select plan</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatINR(p.price_inr)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#5B6472] mb-1">
                    Join Date
                  </label>
                  <Input
                    type="date"
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#5B6472] mb-1">
                  Fitness Goals
                </label>
                <Input
                  placeholder="Fat loss, strength, marathon prep..."
                  value={form.goals}
                  onChange={(e) => setForm({ ...form, goals: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  <Plus className="h-4 w-4" /> {submitting ? "Saving..." : "Save Member"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
