import { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Plus, Trash2, TrendingUp, ReceiptIndianRupee, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { apiFetch } from "@/lib/api";
import { formatINR, formatIST } from "@/lib/format";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";

interface ExpenseRow {
  id: string;
  title: string;
  amount: number;
  expense_date: string;
  paid_via: string;
  is_recurring: number;
  category_name: string | null;
}

interface CategoryOption {
  id: string;
  name: string;
}

interface PnlPoint {
  label: string;
  collections: number;
  expenses: number;
  netProfit: number;
}

export function ExpensesPage() {
  const { session } = useAuth();
  const { theme } = useTheme();
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [pnlTrend, setPnlTrend] = useState<PnlPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    category_id: "",
    title: "",
    amount: "",
    expense_date: new Date().toISOString().slice(0, 10),
    paid_via: "upi",
    is_recurring: false,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        expenses: ExpenseRow[];
        categories: CategoryOption[];
        pnlTrend: PnlPoint[];
      }>("/api/expenses");
      setExpenses(res.expenses);
      setCategories(res.categories);
      setPnlTrend(res.pnlTrend);
      if (res.categories[0]) {
        setForm((f) => ({ ...f, category_id: f.category_id || res.categories[0].id }));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load expenses");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, session?.branchId]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch("/api/expenses", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          amount: Number(form.amount),
        }),
      });
      toast.success("Expense recorded");
      setModalOpen(false);
      setForm((f) => ({ ...f, title: "", amount: "" }));
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add expense");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiFetch(`/api/expenses/${id}`, { method: "DELETE" });
      toast.success("Expense removed");
      await loadData();
    } catch {
      toast.error("Failed to remove expense");
    }
  }

  const latest = pnlTrend[pnlTrend.length - 1];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Expenses &amp; Monthly P&amp;L
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Track rent, electricity, salaries, equipment maintenance, and net branch profitability.
          </p>
        </div>

        <Button variant="accent" size="sm" onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Add Expense
        </Button>
      </div>

      {/* Current Month P&L Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Collections (This Month)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-heading text-2xl font-bold tabular-nums">
              {formatINR(latest?.collections ?? 0)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Expenses (This Month)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-heading text-2xl font-bold tabular-nums">
              {formatINR(latest?.expenses ?? 0)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Net Profit (This Month)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="font-heading text-2xl font-bold tabular-nums flex items-center gap-2">
              {formatINR(latest?.netProfit ?? 0)}
              <TrendingUp className="h-4 w-4 text-emerald-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 6-Month P&L Chart */}
      <Card>
        <CardHeader>
          <CardTitle>6-Month Collections vs. Expenses</CardTitle>
          <CardDescription>Monthly operating cashflow comparison</CardDescription>
        </CardHeader>
        <CardContent className="h-[280px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={pnlTrend} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
              <YAxis
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => (v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`)}
              />
              <Tooltip formatter={(v: number) => formatINR(v)} />
              <Bar dataKey="collections" name="Collections" fill={theme.chartPalette[0]} radius={[6, 6, 0, 0]} maxBarSize={32} />
              <Bar dataKey="expenses" name="Expenses" fill={theme.chartPalette[4]} radius={[6, 6, 0, 0]} maxBarSize={32} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Expenses Ledger */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ReceiptIndianRupee className="h-4 w-4" />
            Expense Ledger
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Expense</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Paid Via</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loading ? (
                <tr><td colSpan={6} className="py-8 text-center text-muted-foreground">Loading...</td></tr>
              ) : expenses.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-muted-foreground">No expenses recorded yet.</td></tr>
              ) : (
                expenses.map((e) => (
                  <tr key={e.id} className="hover:bg-muted/30">
                    <td className="py-3 px-4 text-muted-foreground">{formatIST(e.expense_date)}</td>
                    <td className="py-3 px-4 font-medium">
                      {e.title}
                      {Boolean(e.is_recurring) && (
                        <Badge variant="outline" className="ml-2 text-[10px]">Recurring</Badge>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="secondary">{e.category_name ?? "General"}</Badge>
                    </td>
                    <td className="py-3 px-4 uppercase text-xs text-muted-foreground">
                      {e.paid_via.replace("_", " ")}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">
                      {formatINR(e.amount)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button variant="ghost" size="sm" onClick={() => void handleDelete(e.id)}>
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setModalOpen(false)} />
          <Card className="relative z-10 w-full max-w-md shadow-2xl">
            <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-4">
              <CardTitle>Record Branch Expense</CardTitle>
              <button type="button" onClick={() => setModalOpen(false)} className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-muted cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </CardHeader>
            <CardContent className="pt-5">
              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Category</label>
                  <select
                    required
                    value={form.category_id}
                    onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))}
                    className="w-full min-h-[42px] rounded-xl border border-input bg-card px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option value="">Select category...</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">Title</label>
                  <Input
                    required
                    placeholder="e.g. Monthly Electricity Bill"
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Amount (INR)</label>
                    <Input
                      type="number"
                      min={1}
                      required
                      value={form.amount}
                      onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Paid Via</label>
                    <select
                      value={form.paid_via}
                      onChange={(e) => setForm((f) => ({ ...f, paid_via: e.target.value }))}
                      className="w-full min-h-[42px] rounded-xl border border-input bg-card px-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option value="upi">UPI</option>
                      <option value="cash">Cash</option>
                      <option value="card">Card</option>
                      <option value="bank_transfer">Bank Transfer</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-muted-foreground mb-1.5">Date</label>
                    <Input
                      type="date"
                      required
                      value={form.expense_date}
                      onChange={(e) => setForm((f) => ({ ...f, expense_date: e.target.value }))}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
                  <Button type="submit" variant="accent" disabled={saving}>
                    {saving ? "Saving..." : "Save Expense"}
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
