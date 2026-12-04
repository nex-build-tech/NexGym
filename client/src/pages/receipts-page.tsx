import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  FileText,
  Plus,
  Search,
  Printer,
  IndianRupee,
  ReceiptIndianRupee,
  CheckCircle2,
  X,
  MessageCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api";
import { formatINR, formatIST } from "@/lib/format";
import { openWebWhatsApp } from "@/lib/whatsapp";
import { useAuth } from "@/context/auth-context";

interface ReceiptRow {
  id: string;
  receipt_number: string;
  issued_at: string;
  payment_id: string;
  amount: number;
  gst_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  payment_mode: string;
  reference_no: string | null;
  notes: string | null;
  member_id: string;
  member_name: string;
  member_code: string;
  member_phone: string;
  plan_name: string | null;
  org_name: string;
  org_gstin: string | null;
  org_address: string | null;
  org_city: string | null;
  branch_name: string;
}

interface MemberOption {
  id: string;
  full_name: string;
  member_code: string;
  phone: string;
  balance_due: number;
  plan_name: string | null;
}

interface PlanOption {
  id: string;
  name: string;
  price_inr: number;
  gst_percent: number;
  duration_days: number;
}

const MODE_FILTERS = [
  { value: "all", label: "All Modes" },
  { value: "upi", label: "UPI" },
  { value: "card", label: "Card" },
  { value: "cash", label: "Cash" },
  { value: "bank_transfer", label: "Bank Transfer" },
];

export function ReceiptsPage() {
  const { session } = useAuth();
  const [searchParams] = useSearchParams();
  const [receipts, setReceipts] = useState<ReceiptRow[]>([]);
  const [summary, setSummary] = useState({
    todayTotal: 0,
    monthTotal: 0,
    monthGst: 0,
    monthCount: 0,
  });
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modeFilter, setModeFilter] = useState("all");

  const [collectOpen, setCollectOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [previewReceipt, setPreviewReceipt] = useState<ReceiptRow | null>(null);

  const [form, setForm] = useState({
    member_id: "",
    plan_id: searchParams.get("planId") ?? "",
    amount: "",
    discount_amount: "0",
    payment_mode: "upi",
    reference_no: "",
    notes: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("q", search.trim());
      if (modeFilter !== "all") qs.set("mode", modeFilter);

      const [rRes, mRes, pRes] = await Promise.all([
        apiFetch<{
          receipts: ReceiptRow[];
          summary: typeof summary;
        }>(`/api/receipts?${qs.toString()}`),
        apiFetch<{ members: MemberOption[] }>("/api/members"),
        apiFetch<{ plans: PlanOption[] }>("/api/plans"),
      ]);

      setReceipts(rRes.receipts);
      setSummary(rRes.summary);
      setMembers(mRes.members);
      setPlans(pRes.plans);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load receipts");
    } finally {
      setLoading(false);
    }
  }, [search, modeFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData, session?.branchId]);

  useEffect(() => {
    if (searchParams.get("planId")) {
      setCollectOpen(true);
    }
  }, [searchParams]);

  function handlePlanSelect(planId: string) {
    const plan = plans.find((p) => p.id === planId);
    if (!plan) {
      setForm((f) => ({ ...f, plan_id: "" }));
      return;
    }
    const base = Math.max(0, Number(plan.price_inr) - (Number(form.discount_amount) || 0));
    const total = Math.round(base * (1 + Number(plan.gst_percent) / 100));
    setForm((f) => ({ ...f, plan_id: planId, amount: String(total) }));
  }

  function handleMemberSelect(memberId: string) {
    const member = members.find((m) => m.id === memberId);
    setForm((f) => ({
      ...f,
      member_id: memberId,
      amount: !f.plan_id && member && Number(member.balance_due) > 0
        ? String(member.balance_due)
        : f.amount,
    }));
  }

  async function handleCollectFee(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiFetch<{ receiptNumber: string }>("/api/receipts/collect", {
        method: "POST",
        body: JSON.stringify({
          member_id: form.member_id,
          plan_id: form.plan_id || undefined,
          amount: Number(form.amount),
          discount_amount: Number(form.discount_amount) || 0,
          payment_mode: form.payment_mode,
          reference_no: form.reference_no,
          notes: form.notes,
        }),
      });
      toast.success(`Receipt ${res.receiptNumber} issued`);
      setCollectOpen(false);
      setForm({
        member_id: "",
        plan_id: "",
        amount: "",
        discount_amount: "0",
        payment_mode: "upi",
        reference_no: "",
        notes: "",
      });
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to collect fee");
    } finally {
      setSubmitting(false);
    }
  }

  const enteredAmount = Number(form.amount) || 0;
  const estBase = Number((enteredAmount / 1.18).toFixed(2));
  const estGst = Number((enteredAmount - estBase).toFixed(2));

  function handlePrintReceipt(r: ReceiptRow) {
    const win = window.open("", "_blank", "width=820,height=920");
    if (!win) {
      toast.error("Please allow pop-ups to print the receipt.");
      return;
    }
    const baseAmt = Number(r.amount) - Number(r.gst_amount);
    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt ${r.receipt_number} - ${r.org_name}</title>
  <style>
    @page { size: A4; margin: 18mm; }
    * { box-sizing: border-box; }
    body { font-family: "Inter", system-ui, -apple-system, sans-serif; color: #0B0D12; margin: 0; padding: 24px; background: #fff; }
    .sheet { max-width: 680px; margin: 0 auto; border: 1px solid #E2E5EB; border-radius: 16px; padding: 32px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0B0D12; padding-bottom: 20px; margin-bottom: 24px; }
    .brand { display: flex; align-items: center; gap: 14px; }
    .emblem { width: 48px; height: 48px; border-radius: 12px; background: #0B0D12; color: #C6F432; display: flex; align-items: center; justify-content: center; }
    .org-name { font-size: 22px; font-weight: 700; margin: 0; letter-spacing: -0.02em; }
    .org-meta { font-size: 12px; color: #5C6473; margin-top: 4px; line-height: 1.5; }
    .inv-badge { text-align: right; }
    .inv-title { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; color: #5C6473; }
    .inv-num { font-size: 18px; font-weight: 700; margin-top: 4px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 24px; background: #F8F9FB; border: 1px solid #E2E5EB; border-radius: 12px; padding: 16px; }
    .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #5C6473; margin-bottom: 4px; }
    .val { font-size: 13px; font-weight: 600; }
    .sub { font-size: 12px; color: #5C6473; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.08em; color: #5C6473; border-bottom: 1px solid #E2E5EB; padding: 10px 8px; }
    th.right, td.right { text-align: right; }
    td { padding: 12px 8px; font-size: 13px; border-bottom: 1px solid #EEF0F4; }
    .total-row td { border-top: 2px solid #0B0D12; border-bottom: none; font-size: 16px; font-weight: 700; padding-top: 14px; }
    .footer { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 32px; padding-top: 16px; border-top: 1px dashed #D1D5DB; font-size: 11px; color: #5C6473; }
    .stamp { border: 1px solid #0B0D12; color: #0B0D12; padding: 4px 10px; border-radius: 6px; font-weight: 700; font-size: 10px; text-transform: uppercase; letter-spacing: 0.1em; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="brand">
        <div class="emblem">
          <svg width="26" height="26" viewBox="0 0 36 36" fill="none">
            <path d="M18 3L31 8.5V17.5C31 25.4 25.4 31.6 18 33.5C10.6 31.6 5 25.4 5 17.5V8.5L18 3Z" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
            <path d="M11.5 18H24.5M13.5 14V22M22.5 14V22M10.5 15.5V20.5M25.5 15.5V20.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
          </svg>
        </div>
        <div>
          <h1 class="org-name">${r.org_name}</h1>
          <div class="org-meta">
            ${r.branch_name}${r.org_city ? `, ${r.org_city}` : ""}${r.org_address ? ` · ${r.org_address}` : ""}<br/>
            ${r.org_gstin ? `GSTIN: <strong>${r.org_gstin}</strong>` : ""}
          </div>
        </div>
      </div>
      <div class="inv-badge">
        <div class="inv-title">Tax Invoice / Receipt</div>
        <div class="inv-num">${r.receipt_number}</div>
        <div class="sub">${formatIST(r.issued_at)}</div>
      </div>
    </div>

    <div class="grid">
      <div>
        <div class="label">Billed To</div>
        <div class="val">${r.member_name}</div>
        <div class="sub">${r.member_code} · ${r.member_phone}</div>
      </div>
      <div style="text-align: right;">
        <div class="label">Payment Details</div>
        <div class="val" style="text-transform: uppercase;">${r.payment_mode.replace("_", " ")}</div>
        <div class="sub">${r.reference_no ? `Ref: ${r.reference_no}` : "Verified Collection"}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th class="right">Amount</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>${r.plan_name ?? "Membership Fee"}</strong><div class="sub">Taxable Value</div></td>
          <td class="right">${formatINR(baseAmt, true)}</td>
        </tr>
        <tr>
          <td>CGST (9%)</td>
          <td class="right">${formatINR(r.cgst_amount, true)}</td>
        </tr>
        <tr>
          <td>SGST (9%)</td>
          <td class="right">${formatINR(r.sgst_amount, true)}</td>
        </tr>
        <tr class="total-row">
          <td>Total Paid (INR)</td>
          <td class="right">${formatINR(r.amount, true)}</td>
        </tr>
      </tbody>
    </table>

    <div class="footer">
      <div>
        Thank you for training with <strong>${r.org_name}</strong>.<br/>
        This is a computer-generated GST receipt and does not require a physical signature.
      </div>
      <div class="stamp">PAID</div>
    </div>
  </div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`;
    win.document.write(html);
    win.document.close();
  }

  function buildReceiptWhatsAppMessage(r: ReceiptRow): string {
    const taxable = Number(r.amount) - Number(r.gst_amount);
    const lines = [
      `*Payment Receipt — ${r.org_name}*`,
      `Branch: ${r.branch_name}`,
      `Receipt No: *${r.receipt_number}*`,
      `Date: ${formatIST(r.issued_at)}`,
      ``,
      `Member: ${r.member_name} (${r.member_code})`,
      `Item: ${r.plan_name ?? "Membership Payment"}`,
      `Taxable Value: ${formatINR(taxable, true)}`,
      `CGST (9%): ${formatINR(r.cgst_amount, true)}`,
      `SGST (9%): ${formatINR(r.sgst_amount, true)}`,
      `*Total Paid: ${formatINR(r.amount, true)}*`,
      `Payment Mode: ${r.payment_mode.replace("_", " ").toUpperCase()}`,
    ];
    if (r.reference_no) {
      lines.push(`Ref No: ${r.reference_no}`);
    }
    if (r.org_gstin) {
      lines.push(`GSTIN: ${r.org_gstin}`);
    }
    lines.push("", `Thank you for training with ${r.org_name}!`);
    return lines.join("\n");
  }

  function handleShareWhatsApp(r: ReceiptRow) {
    const message = buildReceiptWhatsAppMessage(r);
    const opened = openWebWhatsApp(r.member_phone, message);
    if (!opened) {
      toast.error("Please allow pop-ups to open Web WhatsApp");
    } else {
      toast.success(`Opening Web WhatsApp for ${r.member_name}`);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            GST Receipts &amp; Fee Ledger
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Collect full or part-payments, split CGST/SGST automatically, and print tax receipts.
          </p>
        </div>

        <Button variant="accent" size="sm" onClick={() => setCollectOpen(true)}>
          <Plus className="h-4 w-4" />
          Collect Fee
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Collected Today
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-heading text-2xl font-bold tabular-nums">
              {formatINR(summary.todayTotal)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Monthly Collections
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-heading text-2xl font-bold tabular-nums">
              {formatINR(summary.monthTotal)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Monthly GST (CGST + SGST)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-heading text-2xl font-bold tabular-nums">
              {formatINR(summary.monthGst)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Receipts Issued (Month)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-heading text-2xl font-bold tabular-nums">
              {summary.monthCount}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search & Mode Filters */}
      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Search receipt #, member name, code or phone..."
              className="pl-10"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {MODE_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setModeFilter(f.value)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                  modeFilter === f.value
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Receipts Table */}
      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="py-3.5 px-4">Receipt #</th>
                <th className="py-3.5 px-4">Member</th>
                <th className="py-3.5 px-4">Plan / Item</th>
                <th className="py-3.5 px-4">Mode</th>
                <th className="py-3.5 px-4">GST Split</th>
                <th className="py-3.5 px-4 text-right">Amount</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-muted-foreground">
                    Loading receipts...
                  </td>
                </tr>
              ) : receipts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-muted-foreground">
                    No receipts match your filter.
                  </td>
                </tr>
              ) : (
                receipts.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3.5 px-4 font-medium">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                        <span>{r.receipt_number}</span>
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {formatIST(r.issued_at)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-foreground">{r.member_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {r.member_code} · {r.member_phone}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-muted-foreground">
                      {r.plan_name ?? "Membership Payment"}
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant="secondary" className="uppercase text-[10px]">
                        {r.payment_mode.replace("_", " ")}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-muted-foreground tabular-nums">
                      CGST {formatINR(r.cgst_amount)} · SGST {formatINR(r.sgst_amount)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold tabular-nums">
                      {formatINR(r.amount)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleShareWhatsApp(r)}
                          title="Share receipt on Web WhatsApp"
                        >
                          <MessageCircle className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          WhatsApp
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setPreviewReceipt(r)}
                        >
                          <Printer className="h-3.5 w-3.5" />
                          View
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Collect Fee Modal */}
      {collectOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setCollectOpen(false)}
          />
          <Card className="relative z-10 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ReceiptIndianRupee className="h-5 w-5" />
                  Collect Fee &amp; Issue GST Receipt
                </CardTitle>
                <CardDescription>
                  Record a new plan payment or clear a pending member balance.
                </CardDescription>
              </div>
              <button
                type="button"
                onClick={() => setCollectOpen(false)}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>

            <CardContent className="pt-5">
              <form onSubmit={handleCollectFee} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                    Select Member
                  </label>
                  <select
                    required
                    value={form.member_id}
                    onChange={(e) => handleMemberSelect(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="">Choose a member...</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name} ({m.member_code})
                        {Number(m.balance_due) > 0
                          ? ` — Due: ${formatINR(m.balance_due)}`
                          : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                    Membership Plan <span className="opacity-60">(optional if paying balance due)</span>
                  </label>
                  <select
                    value={form.plan_id}
                    onChange={(e) => handlePlanSelect(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="">Pay existing balance / custom fee</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatINR(p.price_inr)} + {p.gst_percent}% GST
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                      Amount Collected (INR)
                    </label>
                    <Input
                      type="number"
                      min={1}
                      required
                      placeholder="e.g. 2950"
                      value={form.amount}
                      onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                      Discount (INR)
                    </label>
                    <Input
                      type="number"
                      min={0}
                      value={form.discount_amount}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, discount_amount: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                      Payment Mode
                    </label>
                    <select
                      value={form.payment_mode}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, payment_mode: e.target.value }))
                      }
                      className="w-full min-h-[42px] rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option value="upi">UPI</option>
                      <option value="card">Card</option>
                      <option value="cash">Cash</option>
                      <option value="bank_transfer">Bank Transfer</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                      UTR / Reference No.
                    </label>
                    <Input
                      placeholder="Optional"
                      value={form.reference_no}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, reference_no: e.target.value }))
                      }
                    />
                  </div>
                </div>

                <div className="rounded-xl bg-muted/60 border border-border p-3 text-xs space-y-1">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Taxable Value (est.)</span>
                    <span>{formatINR(estBase)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>CGST (9%) + SGST (9%)</span>
                    <span>{formatINR(estGst)}</span>
                  </div>
                  <div className="flex justify-between font-semibold text-foreground pt-1 border-t border-border">
                    <span>Total Receipt Value</span>
                    <span>{formatINR(enteredAmount)}</span>
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <Button type="button" variant="outline" onClick={() => setCollectOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="accent" disabled={submitting}>
                    <IndianRupee className="h-4 w-4" />
                    {submitting ? "Issuing..." : "Collect & Issue Receipt"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Branded GST Receipt Preview Modal */}
      {previewReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setPreviewReceipt(null)}
          />
          <Card className="relative z-10 w-full max-w-md shadow-2xl">
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                <div>
                  <CardTitle className="text-base">{previewReceipt.receipt_number}</CardTitle>
                  <CardDescription>Tax Invoice / Payment Receipt</CardDescription>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewReceipt(null)}
                className="h-8 w-8 rounded-lg flex items-center justify-center text-muted-foreground hover:bg-muted cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </CardHeader>

            <CardContent className="pt-5 space-y-4 text-sm">
              <div className="rounded-xl bg-muted/50 border border-border p-4 flex items-center gap-3.5">
                <div className="h-11 w-11 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 36 36" fill="none" className="h-6 w-6">
                    <path d="M18 3L31 8.5V17.5C31 25.4 25.4 31.6 18 33.5C10.6 31.6 5 25.4 5 17.5V8.5L18 3Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
                    <path d="M11.5 18H24.5M13.5 14V22M22.5 14V22M10.5 15.5V20.5M25.5 15.5V20.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                  </svg>
                </div>
                <div className="space-y-0.5">
                  <div className="font-heading font-bold text-base text-foreground">
                    {previewReceipt.org_name}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Branch: {previewReceipt.branch_name}
                    {previewReceipt.org_city ? `, ${previewReceipt.org_city}` : ""}
                  </div>
                  {previewReceipt.org_gstin && (
                    <div className="text-xs font-medium text-foreground">
                      GSTIN: {previewReceipt.org_gstin}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-muted-foreground">Billed To</div>
                  <div className="font-semibold text-foreground mt-0.5">
                    {previewReceipt.member_name}
                  </div>
                  <div className="text-muted-foreground">{previewReceipt.member_code}</div>
                </div>
                <div className="text-right">
                  <div className="text-muted-foreground">Issued On</div>
                  <div className="font-semibold text-foreground mt-0.5">
                    {formatIST(previewReceipt.issued_at)}
                  </div>
                  <div className="text-muted-foreground uppercase">
                    {previewReceipt.payment_mode.replace("_", " ")}
                  </div>
                </div>
              </div>

              <div className="border-t border-b border-border py-3 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">
                    {previewReceipt.plan_name ?? "Membership Fee"}
                  </span>
                  <span className="font-medium tabular-nums">
                    {formatINR(Number(previewReceipt.amount) - Number(previewReceipt.gst_amount))}
                  </span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>CGST</span>
                  <span className="tabular-nums">{formatINR(previewReceipt.cgst_amount)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>SGST</span>
                  <span className="tabular-nums">{formatINR(previewReceipt.sgst_amount)}</span>
                </div>
              </div>

              <div className="flex items-center justify-between font-heading text-lg font-bold">
                <span>Total Paid</span>
                <span className="tabular-nums">{formatINR(previewReceipt.amount)}</span>
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setPreviewReceipt(null)}>
                  Close
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleShareWhatsApp(previewReceipt)}
                >
                  <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  Share on WhatsApp
                </Button>
                <Button variant="accent" onClick={() => handlePrintReceipt(previewReceipt)}>
                  <Printer className="h-4 w-4" />
                  Print / Save PDF
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
