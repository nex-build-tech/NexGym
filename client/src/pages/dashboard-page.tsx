import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowUpRight,
  ArrowDownRight,
  Users,
  IndianRupee,
  TrendingUp,
  AlertTriangle,
  Dumbbell,
  Target,
  RefreshCw,
  UserPlus,
  ChevronRight,
  CreditCard,
  Clock,
  CheckCircle,
  Award,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { StatusBadge, type MemberStatus } from "@/components/shared/status-badge";
import { useAuth } from "@/context/auth-context";
import { useTheme } from "@/context/theme-context";
import { apiFetch } from "@/lib/api";
import { formatINR, formatIST } from "@/lib/format";

interface TrainerDashboardData {
  isTrainerView: true;
  trainer: {
    id: string;
    full_name: string;
    specialization: string | null;
    commission_type: string;
    commission_value: number;
  } | null;
  trainerKpis: {
    activeClients: number;
    sessionsThisMonth: number;
    sessionsRemaining: number;
    commissionThisMonth: number;
  };
  sessionsTrend: { monthKey: string; label: string; sessions: number }[];
  myClients: {
    id: string;
    sessions_total: number;
    sessions_used: number;
    fee_paid: number;
    end_date: string;
    status: string;
    member_name: string;
    member_code: string;
    member_phone: string;
    package_name: string;
  }[];
  recentSessions: {
    id: string;
    completed_at: string | null;
    scheduled_at: string;
    status: string;
    notes: string | null;
    member_name: string;
    member_code: string;
  }[];
  myPayouts: {
    id: string;
    month_key: string;
    total_sessions: number;
    gross_pt_fee: number;
    commission_amount: number;
    status: string;
  }[];
}

interface DashboardData {
  isTrainerView?: false;
  kpis: {
    activeMembers: number;
    expiringSoon: number;
    expiredMembers: number;
    frozenMembers: number;
    totalMembers: number;
    collectedThisMonth: number;
    collectedLastMonth: number;
    expensesThisMonth: number;
    netProfitThisMonth: number;
    pendingDues: number;
    activePtCount: number;
    openLeadsCount: number;
  };
  revenueTrend: {
    monthKey: string;
    label: string;
    collections: number;
    expenses: number;
    netProfit: number;
    newMembers: number;
  }[];
  memberStatusBreakdown: {
    status: MemberStatus;
    label: string;
    count: number;
  }[];
  paymentModes: {
    mode: string;
    label: string;
    amount: number;
    count: number;
  }[];
  planBreakdown: {
    name: string;
    subscribers: number;
    revenue: number;
  }[];
  leadFunnel: {
    stage: string;
    label: string;
    count: number;
  }[];
  upcomingExpiries: {
    id: string;
    member_code: string;
    full_name: string;
    phone: string;
    status: MemberStatus;
    plan_name: string | null;
    end_date: string;
    balance_due: number;
  }[];
  recentPayments: {
    id: string;
    member_id: string;
    member_name: string;
    member_code: string;
    amount: number;
    payment_mode: string;
    paid_at: string;
  }[];
}

function ChartTooltip({
  active,
  payload,
  label,
  isCurrency = true,
}: {
  active?: boolean;
  payload?: Array<{ name: string; value: number; color: string }>;
  label?: string;
  isCurrency?: boolean;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border bg-popover/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg text-xs">
      {label && <div className="font-semibold text-foreground mb-1.5">{label}</div>}
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={entry.name} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="font-semibold text-foreground tabular-nums">
              {isCurrency ? formatINR(entry.value) : entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardPage() {
  const { session } = useAuth();
  const { theme } = useTheme();
  const [data, setData] = useState<DashboardData | TrainerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [chartView, setChartView] = useState<"finance" | "growth">("finance");

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<DashboardData | TrainerDashboardData>("/api/dashboard");
      setData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard, session?.branchId]);

  async function logTrainerSession(enrollmentId: string) {
    try {
      await apiFetch(`/api/pt/enrollments/${enrollmentId}/log-session`, {
        method: "POST",
      });
      toast.success("PT session logged");
      await loadDashboard();
    } catch {
      toast.error("Failed to log session");
    }
  }

  if (session?.role === "trainer" || data?.isTrainerView) {
    const tData = data as TrainerDashboardData | null;
    const tk = tData?.trainerKpis;

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
                Trainer Workspace
              </h1>
              <Badge variant="accent" className="text-[11px]">
                {tData?.trainer?.specialization ?? "Personal Trainer"}
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              Welcome back, {session?.fullName} · Your assigned PT clients, sessions &amp; commissions
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadDashboard()}
              disabled={loading}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Link to="/pt">
              <Button variant="accent" size="sm">
                <Dumbbell className="h-3.5 w-3.5" />
                View All My PT Logs
              </Button>
            </Link>
          </div>
        </div>

        {/* Trainer KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                My Active PT Clients
              </CardTitle>
              <Users className="h-4 w-4 text-emerald-500" />
            </CardHeader>
            <CardContent>
              <div className="font-heading text-3xl font-bold tabular-nums">
                {loading ? "—" : tk?.activeClients ?? 0}
              </div>
              <p className="text-xs text-muted-foreground mt-1">Assigned to you</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Sessions This Month
              </CardTitle>
              <CheckCircle className="h-4 w-4 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="font-heading text-3xl font-bold tabular-nums">
                {loading ? "—" : tk?.sessionsThisMonth ?? 0}
              </div>
              <p className="text-xs text-muted-foreground mt-1">Completed workouts</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Sessions Remaining
              </CardTitle>
              <Clock className="h-4 w-4 text-amber-500" />
            </CardHeader>
            <CardContent>
              <div className="font-heading text-3xl font-bold tabular-nums">
                {loading ? "—" : tk?.sessionsRemaining ?? 0}
              </div>
              <p className="text-xs text-muted-foreground mt-1">Across active clients</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Est. Commission
              </CardTitle>
              <Award className="h-4 w-4 text-violet-500" />
            </CardHeader>
            <CardContent>
              <div className="font-heading text-3xl font-bold tabular-nums">
                {loading ? "—" : formatINR(tk?.commissionThisMonth ?? 0)}
              </div>
              <p className="text-xs text-muted-foreground mt-1">Current month</p>
            </CardContent>
          </Card>
        </div>

        {/* Sessions Chart + My Clients */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>My PT Sessions (6 Months)</CardTitle>
              <CardDescription>Completed training sessions per month</CardDescription>
            </CardHeader>
            <CardContent className="h-[280px]">
              {tData?.sessionsTrend && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={tData.sessionsTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} axisLine={false} tickLine={false} allowDecimals={false} />
                    <Tooltip content={<ChartTooltip isCurrency={false} />} />
                    <Bar dataKey="sessions" name="Sessions" fill={theme.chartPalette[0]} radius={[8, 8, 0, 0]} maxBarSize={38} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>My Assigned PT Clients</CardTitle>
              <CardDescription>Log completed sessions directly from your dashboard</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 max-h-[320px] overflow-y-auto">
              {!tData?.myClients.length ? (
                <p className="text-xs text-muted-foreground py-8 text-center">No PT clients assigned to you yet.</p>
              ) : (
                tData.myClients.map((c) => {
                  const pct = Math.round((c.sessions_used / Math.max(1, c.sessions_total)) * 100);
                  return (
                    <div key={c.id} className="rounded-xl border border-border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-sm truncate">{c.member_name}</span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {c.sessions_used} / {c.sessions_total} sessions
                          </span>
                        </div>
                        <Progress value={pct} />
                        <div className="text-[11px] text-muted-foreground">
                          {c.package_name} · Ends {formatIST(c.end_date)}
                        </div>
                      </div>
                      {c.status === "active" && (
                        <Button variant="outline" size="sm" onClick={() => void logTrainerSession(c.id)}>
                          <CheckCircle className="h-3.5 w-3.5" />
                          Log Session
                        </Button>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>

        {/* Recent Sessions & Payouts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">My Recent Session Logs</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border">
              {!tData?.recentSessions.length ? (
                <p className="text-xs text-muted-foreground py-6 text-center">No sessions logged yet.</p>
              ) : (
                tData.recentSessions.map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-foreground">{s.member_name}</div>
                      <div className="text-muted-foreground">
                        {formatIST(s.completed_at ?? s.scheduled_at, "dd MMM yyyy, hh:mm a")}
                        {s.notes ? ` · ${s.notes}` : ""}
                      </div>
                    </div>
                    <Badge variant="success" className="text-[10px] capitalize">{s.status}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">My Commission Payouts</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border">
              {!tData?.myPayouts.length ? (
                <p className="text-xs text-muted-foreground py-6 text-center">No payout records yet.</p>
              ) : (
                tData.myPayouts.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-foreground">{p.month_key}</div>
                      <div className="text-muted-foreground">{p.total_sessions} sessions</div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold tabular-nums">{formatINR(p.commission_amount)}</div>
                      <Badge variant={p.status === "paid" ? "success" : "warning"} className="text-[10px] capitalize">
                        {p.status}
                      </Badge>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const adminData = data as DashboardData | null;
  const kpis = adminData?.kpis;
  const momDelta =
    kpis && kpis.collectedLastMonth > 0
      ? Math.round(
          ((kpis.collectedThisMonth - kpis.collectedLastMonth) /
            kpis.collectedLastMonth) *
            100
        )
      : 0;

  const statusColors: Record<string, string> = {
    active: theme.chartPalette[0],
    expiring: theme.chartPalette[2],
    expired: theme.chartPalette[4],
    frozen: theme.chartPalette[1],
  };

  const totalPayments90d =
    adminData?.paymentModes.reduce((sum, item) => sum + item.amount, 0) ?? 0;
  const maxPlanSubs = Math.max(
    1,
    ...(adminData?.planBreakdown.map((p) => p.subscribers) ?? [1])
  );

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-heading text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Club Overview
            </h1>
            <Badge variant="accent" className="text-[11px]">
              {session?.branchName}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Welcome back, {session?.fullName} · Real-time membership, revenue &amp;
            pipeline intelligence
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadDashboard()}
            disabled={loading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Link to="/members">
            <Button variant="accent" size="sm">
              <UserPlus className="h-3.5 w-3.5" />
              Manage Members
            </Button>
          </Link>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Active Members
            </CardTitle>
            <div className="h-8 w-8 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Users className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="font-heading text-3xl font-bold tabular-nums">
              {loading ? "—" : kpis?.activeMembers ?? 0}
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>of {kpis?.totalMembers ?? 0} total members</span>
              <Badge variant="success">
                {kpis && kpis.totalMembers > 0
                  ? `${Math.round((kpis.activeMembers / kpis.totalMembers) * 100)}%`
                  : "0%"}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Monthly Collections
            </CardTitle>
            <div className="h-8 w-8 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <IndianRupee className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="font-heading text-3xl font-bold tabular-nums">
              {loading ? "—" : formatINR(kpis?.collectedThisMonth ?? 0)}
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>Last mo: {formatINR(kpis?.collectedLastMonth ?? 0)}</span>
              <Badge variant={momDelta >= 0 ? "success" : "destructive"}>
                {momDelta >= 0 ? (
                  <ArrowUpRight className="h-3 w-3" />
                ) : (
                  <ArrowDownRight className="h-3 w-3" />
                )}
                {Math.abs(momDelta)}%
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Net P&amp;L (This Month)
            </CardTitle>
            <div className="h-8 w-8 rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center">
              <TrendingUp className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="font-heading text-3xl font-bold tabular-nums">
              {loading ? "—" : formatINR(kpis?.netProfitThisMonth ?? 0)}
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>Expenses: {formatINR(kpis?.expensesThisMonth ?? 0)}</span>
              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                <Dumbbell className="h-3 w-3" />
                {kpis?.activePtCount ?? 0} PT active
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Pending Dues &amp; Renewals
            </CardTitle>
            <div className="h-8 w-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="font-heading text-3xl font-bold tabular-nums">
              {loading ? "—" : formatINR(kpis?.pendingDues ?? 0)}
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>{kpis?.expiringSoon ?? 0} expiring soon</span>
              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                <Target className="h-3 w-3" />
                {kpis?.openLeadsCount ?? 0} open leads
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* 6-Month Revenue vs Expenses / Member Growth Chart */}
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4">
            <div>
              <CardTitle>
                {chartView === "finance"
                  ? "Collections vs. Expenses (6 Months)"
                  : "New Member Acquisition (6 Months)"}
              </CardTitle>
              <CardDescription>
                {chartView === "finance"
                  ? "Monthly cashflow performance across memberships and operating expenses"
                  : "Monthly new member sign-ups at this branch"}
              </CardDescription>
            </div>
            <div className="inline-flex rounded-xl bg-muted p-1 self-start">
              <button
                type="button"
                onClick={() => setChartView("finance")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  chartView === "finance"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Revenue &amp; P&amp;L
              </button>
              <button
                type="button"
                onClick={() => setChartView("growth")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  chartView === "growth"
                    ? "bg-card text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Member Growth
              </button>
            </div>
          </CardHeader>
          <CardContent className="h-[310px] pt-2">
            {adminData?.revenueTrend && (
              <ResponsiveContainer width="100%" height="100%">
                {chartView === "finance" ? (
                  <AreaChart
                    data={adminData.revenueTrend}
                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="collectionsGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={theme.chartPalette[0]} stopOpacity={0.28} />
                        <stop offset="95%" stopColor={theme.chartPalette[0]} stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="expensesGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={theme.chartPalette[4]} stopOpacity={0.22} />
                        <stop offset="95%" stopColor={theme.chartPalette[4]} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v: number) =>
                        v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`
                      }
                    />
                    <Tooltip content={<ChartTooltip isCurrency />} />
                    <Area
                      type="monotone"
                      dataKey="collections"
                      name="Collections"
                      stroke={theme.chartPalette[0]}
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#collectionsGrad)"
                    />
                    <Area
                      type="monotone"
                      dataKey="expenses"
                      name="Expenses"
                      stroke={theme.chartPalette[4]}
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#expensesGrad)"
                    />
                  </AreaChart>
                ) : (
                  <BarChart
                    data={adminData.revenueTrend}
                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                      axisLine={false}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip content={<ChartTooltip isCurrency={false} />} />
                    <Bar
                      dataKey="newMembers"
                      name="New Members"
                      fill={theme.chartPalette[1]}
                      radius={[8, 8, 0, 0]}
                      maxBarSize={44}
                    />
                  </BarChart>
                )}
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Membership Status Donut Chart */}
        <Card className="lg:col-span-4 flex flex-col">
          <CardHeader>
            <CardTitle>Membership Health</CardTitle>
            <CardDescription>Distribution by current subscription status</CardDescription>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-between">
            <div className="relative h-[200px]">
              {adminData?.memberStatusBreakdown && (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={adminData.memberStatusBreakdown}
                      dataKey="count"
                      nameKey="label"
                      innerRadius={58}
                      outerRadius={82}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {adminData.memberStatusBreakdown.map((entry) => (
                        <Cell
                          key={entry.status}
                          fill={statusColors[entry.status] ?? theme.chartPalette[0]}
                        />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip isCurrency={false} />} />
                  </PieChart>
                </ResponsiveContainer>
              )}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-heading text-2xl font-bold tabular-nums">
                  {kpis?.totalMembers ?? 0}
                </span>
                <span className="text-[11px] text-muted-foreground">Members</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2">
              {adminData?.memberStatusBreakdown.map((item) => (
                <div
                  key={item.status}
                  className="flex items-center justify-between rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs"
                >
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: statusColors[item.status] ?? theme.chartPalette[0],
                      }}
                    />
                    {item.label}
                  </span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {item.count}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Secondary Analytics Row: Lead Funnel, Payment Modes, Top Plans */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {/* Lead Conversion Funnel */}
        <Card>
          <CardHeader>
            <CardTitle>Lead Conversion Funnel</CardTitle>
            <CardDescription>Enquiry stages from walk-in &amp; digital channels</CardDescription>
          </CardHeader>
          <CardContent className="h-[230px]">
            {adminData?.leadFunnel && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={adminData.leadFunnel}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    axisLine={false}
                    tickLine={false}
                    allowDecimals={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={86}
                    tick={{ fontSize: 12, fill: "var(--foreground)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChartTooltip isCurrency={false} />} />
                  <Bar dataKey="count" name="Leads" radius={[0, 6, 6, 0]} maxBarSize={22}>
                    {adminData.leadFunnel.map((entry, idx) => (
                      <Cell
                        key={entry.stage}
                        fill={theme.chartPalette[idx % theme.chartPalette.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Payment Mode Breakdown */}
        <Card>
          <CardHeader>
            <CardTitle>Payment Channels (90 Days)</CardTitle>
            <CardDescription>Share of fee collections by payment mode</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {adminData?.paymentModes.length ? (
              adminData.paymentModes.map((pm) => {
                const pct =
                  totalPayments90d > 0
                    ? Math.round((pm.amount / totalPayments90d) * 100)
                    : 0;
                return (
                  <div key={pm.mode} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground flex items-center gap-2">
                        <CreditCard className="h-3.5 w-3.5 text-muted-foreground" />
                        {pm.label}
                        <span className="text-muted-foreground">({pm.count})</span>
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatINR(pm.amount)} · {pct}%
                      </span>
                    </div>
                    <Progress value={pct} />
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-muted-foreground py-8 text-center">
                No recent payment transactions recorded.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Top Membership Plans */}
        <Card>
          <CardHeader>
            <CardTitle>Top Membership Plans</CardTitle>
            <CardDescription>Active enrollment volume &amp; collected revenue</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {adminData?.planBreakdown.length ? (
              adminData.planBreakdown.map((plan) => (
                <div key={plan.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground truncate max-w-[170px]">
                      {plan.name}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      <strong className="text-foreground">{plan.subscribers}</strong> members ·{" "}
                      {formatINR(plan.revenue)}
                    </span>
                  </div>
                  <Progress value={(plan.subscribers / maxPlanSubs) * 100} />
                </div>
              ))
            ) : (
              <p className="text-xs text-muted-foreground py-8 text-center">
                No plan subscriptions found.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Operational Lists Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Upcoming Expiries */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-amber-500" />
                Upcoming Renewals
              </CardTitle>
              <CardDescription>Members expiring within the next 10 days</CardDescription>
            </div>
            <Link
              to="/members"
              className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
            >
              View all <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {adminData?.upcomingExpiries.length ? (
              <div className="divide-y divide-border">
                {adminData.upcomingExpiries.map((m) => (
                  <Link
                    key={m.id}
                    to={`/members/${m.id}`}
                    className="flex items-center justify-between py-3 hover:bg-muted/40 -mx-2 px-2 rounded-xl transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-foreground truncate">
                        {m.full_name}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {m.member_code} · {m.plan_name ?? "Membership"}
                      </div>
                    </div>
                    <div className="text-right shrink-0 ml-3 space-y-1">
                      <StatusBadge status={m.status} />
                      <div className="text-[11px] text-muted-foreground">
                        Ends {formatIST(m.end_date)}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground py-8 text-center">
                No memberships expiring in the next 10 days.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Recent Fee Collections */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <IndianRupee className="h-4 w-4 text-emerald-500" />
                Recent Collections
              </CardTitle>
              <CardDescription>Latest membership &amp; PT fee receipts</CardDescription>
            </div>
            <Link
              to="/receipts"
              className="text-xs font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
            >
              Receipts <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {adminData?.recentPayments.length ? (
              <div className="divide-y divide-border">
                {adminData.recentPayments.map((p) => (
                  <Link
                    key={p.id}
                    to={`/members/${p.member_id}`}
                    className="flex items-center justify-between py-3 hover:bg-muted/40 -mx-2 px-2 rounded-xl transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-foreground truncate">
                        {p.member_name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {p.member_code} · {formatIST(p.paid_at)}
                      </div>
                    </div>
                    <div className="text-right shrink-0 ml-3">
                      <div className="text-sm font-semibold text-foreground tabular-nums">
                        {formatINR(p.amount)}
                      </div>
                      <Badge variant="secondary" className="text-[10px] uppercase mt-0.5">
                        {p.payment_mode.replace("_", " ")}
                      </Badge>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground py-8 text-center">
                No recent payments recorded.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
