import { Router } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { format, subMonths, startOfMonth } from "date-fns";
import { query } from "../db/mysql.js";
import { type AuthedRequest, resolveSession } from "../middleware/auth.js";

const router = Router();

async function resolveTrainerForDashboard(
  orgId: string,
  userId: string,
  fullName: string,
  phone: string | null
) {
  const digits = (phone || "").replace(/\D/g, "").slice(-10);
  const rows = await query<RowDataPacket[]>(
    `SELECT id, full_name, specialization, commission_type, commission_value
     FROM trainers
     WHERE org_id = ? AND deleted_at IS NULL
       AND (user_id = ? OR full_name = ? OR (? <> '' AND REPLACE(phone, '+91 ', '') LIKE ?))
     LIMIT 1`,
    [orgId, userId, fullName, digits, `%${digits}`]
  );
  return rows[0] ?? null;
}

router.get("/", async (req: AuthedRequest, res) => {
  try {
    const session = await resolveSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const { orgId, branchId } = session;

    if (session.role === "trainer") {
      const trainer = await resolveTrainerForDashboard(
        orgId,
        session.userId,
        session.fullName,
        session.phone
      );

      if (!trainer) {
        res.json({
          isTrainerView: true,
          trainer: null,
          trainerKpis: {
            activeClients: 0,
            sessionsThisMonth: 0,
            sessionsRemaining: 0,
            commissionThisMonth: 0,
          },
          sessionsTrend: [],
          myClients: [],
          recentSessions: [],
          myPayouts: [],
        });
        return;
      }

      const trainerId = String(trainer.id);
      const [myClients, recentSessions, monthlySessionCounts, myPayouts] =
        await Promise.all([
          query<RowDataPacket[]>(
            `SELECT pe.id, pe.sessions_total, pe.sessions_used, pe.fee_paid, pe.end_date, pe.status,
                    m.full_name AS member_name, m.member_code, m.phone AS member_phone,
                    pp.name AS package_name
             FROM pt_enrollments pe
             JOIN members m ON m.id = pe.member_id
             JOIN pt_packages pp ON pp.id = pe.package_id
             WHERE pe.org_id = ? AND pe.trainer_id = ?
             ORDER BY pe.status = 'active' DESC, pe.end_date ASC`,
            [orgId, trainerId]
          ),
          query<RowDataPacket[]>(
            `SELECT ps.id, ps.completed_at, ps.scheduled_at, ps.status, ps.notes,
                    m.full_name AS member_name, m.member_code
             FROM pt_sessions ps
             JOIN members m ON m.id = ps.member_id
             WHERE ps.org_id = ? AND ps.trainer_id = ?
             ORDER BY COALESCE(ps.completed_at, ps.scheduled_at) DESC
             LIMIT 10`,
            [orgId, trainerId]
          ),
          query<RowDataPacket[]>(
            `SELECT DATE_FORMAT(COALESCE(completed_at, scheduled_at), '%Y-%m') AS ym, COUNT(*) AS cnt
             FROM pt_sessions
             WHERE org_id = ? AND trainer_id = ? AND status = 'completed'
               AND COALESCE(completed_at, scheduled_at) >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 MONTH)
             GROUP BY ym`,
            [orgId, trainerId]
          ),
          query<RowDataPacket[]>(
            `SELECT id, month_key, total_sessions, gross_pt_fee, commission_amount, status
             FROM commission_payouts
             WHERE org_id = ? AND trainer_id = ?
             ORDER BY month_key DESC
             LIMIT 6`,
            [orgId, trainerId]
          ),
        ]);

      const now = startOfMonth(new Date());
      const currentYm = format(now, "yyyy-MM");
      const sessMap = new Map(monthlySessionCounts.map((r) => [String(r.ym), Number(r.cnt)]));

      const sessionsTrend = Array.from({ length: 6 }, (_, i) => {
        const d = subMonths(now, 5 - i);
        const ym = format(d, "yyyy-MM");
        return {
          monthKey: ym,
          label: format(d, "MMM yy"),
          sessions: sessMap.get(ym) ?? 0,
        };
      });

      const activeClients = myClients.filter((c) => c.status === "active").length;
      const sessionsRemaining = myClients
        .filter((c) => c.status === "active")
        .reduce((sum, c) => sum + Math.max(0, Number(c.sessions_total) - Number(c.sessions_used)), 0);
      const sessionsThisMonth = sessMap.get(currentYm) ?? 0;
      const currentPayout = myPayouts.find((p) => p.month_key === currentYm);
      const commissionThisMonth = currentPayout
        ? Number(currentPayout.commission_amount)
        : trainer.commission_type === "fixed_per_session"
        ? sessionsThisMonth * Number(trainer.commission_value)
        : Math.round(
            myClients
              .filter((c) => c.status === "active")
              .reduce((s, c) => s + Number(c.fee_paid), 0) *
              (Number(trainer.commission_value) / 100)
          );

      res.json({
        isTrainerView: true,
        trainer,
        trainerKpis: {
          activeClients,
          sessionsThisMonth,
          sessionsRemaining,
          commissionThisMonth,
        },
        sessionsTrend,
        myClients,
        recentSessions,
        myPayouts,
      });
      return;
    }

    const [
      memberStatusRows,
      duesRows,
      thisMonthPayRows,
      lastMonthPayRows,
      thisMonthExpRows,
      ptRows,
      openLeadsRows,
      monthlyCollectionsRows,
      monthlyExpensesRows,
      monthlyNewMembersRows,
      paymentModeRows,
      planRows,
      leadFunnelRows,
      expiringRows,
      recentPaymentsRows,
    ] = await Promise.all([
      query<RowDataPacket[]>(
        `SELECT status, COUNT(*) AS cnt
         FROM members
         WHERE org_id = ? AND branch_id = ? AND deleted_at IS NULL
         GROUP BY status`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT COALESCE(SUM(balance_due), 0) AS total_due
         FROM member_subscriptions
         WHERE org_id = ? AND branch_id = ? AND balance_due > 0`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM payments
         WHERE org_id = ? AND branch_id = ?
           AND DATE_FORMAT(paid_at, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM payments
         WHERE org_id = ? AND branch_id = ?
           AND DATE_FORMAT(paid_at, '%Y-%m') = DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m')`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT COALESCE(SUM(amount), 0) AS total
         FROM expenses
         WHERE org_id = ? AND branch_id = ? AND deleted_at IS NULL
           AND DATE_FORMAT(expense_date, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt
         FROM pt_enrollments
         WHERE org_id = ? AND branch_id = ? AND status = 'active'`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt
         FROM leads
         WHERE org_id = ? AND branch_id = ? AND deleted_at IS NULL
           AND stage IN ('new', 'trial', 'followup')`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT DATE_FORMAT(paid_at, '%Y-%m') AS ym, COALESCE(SUM(amount), 0) AS total
         FROM payments
         WHERE org_id = ? AND branch_id = ?
           AND paid_at >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 MONTH)
         GROUP BY ym`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT DATE_FORMAT(expense_date, '%Y-%m') AS ym, COALESCE(SUM(amount), 0) AS total
         FROM expenses
         WHERE org_id = ? AND branch_id = ? AND deleted_at IS NULL
           AND expense_date >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 MONTH)
         GROUP BY ym`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT DATE_FORMAT(created_at, '%Y-%m') AS ym, COUNT(*) AS cnt
         FROM members
         WHERE org_id = ? AND branch_id = ? AND deleted_at IS NULL
           AND created_at >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 MONTH)
         GROUP BY ym`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT payment_mode, COALESCE(SUM(amount), 0) AS amount, COUNT(*) AS cnt
         FROM payments
         WHERE org_id = ? AND branch_id = ?
           AND paid_at >= DATE_SUB(CURDATE(), INTERVAL 90 DAY)
         GROUP BY payment_mode
         ORDER BY amount DESC`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT mp.name, COUNT(ms.id) AS subscribers, COALESCE(SUM(ms.amount_paid), 0) AS revenue
         FROM membership_plans mp
         LEFT JOIN member_subscriptions ms
           ON ms.plan_id = mp.id AND ms.org_id = mp.org_id AND ms.branch_id = mp.branch_id
         WHERE mp.org_id = ? AND mp.branch_id = ? AND mp.deleted_at IS NULL
         GROUP BY mp.id, mp.name
         ORDER BY subscribers DESC, revenue DESC
         LIMIT 6`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT stage, COUNT(*) AS cnt
         FROM leads
         WHERE org_id = ? AND branch_id = ? AND deleted_at IS NULL
         GROUP BY stage`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT m.id, m.member_code, m.full_name, m.phone, m.status,
                mp.name AS plan_name, ms.end_date, COALESCE(ms.balance_due, 0) AS balance_due
         FROM members m
         JOIN member_subscriptions ms ON ms.id = (
           SELECT ms2.id FROM member_subscriptions ms2
           WHERE ms2.member_id = m.id
           ORDER BY ms2.end_date DESC, ms2.created_at DESC
           LIMIT 1
         )
         LEFT JOIN membership_plans mp ON mp.id = ms.plan_id
         WHERE m.org_id = ? AND m.branch_id = ? AND m.deleted_at IS NULL
           AND (m.status = 'expiring' OR (ms.end_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 10 DAY)))
         ORDER BY ms.end_date ASC
         LIMIT 6`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT p.id, p.member_id, m.full_name AS member_name, m.member_code,
                p.amount, p.payment_mode, p.paid_at
         FROM payments p
         JOIN members m ON m.id = p.member_id
         WHERE p.org_id = ? AND p.branch_id = ?
         ORDER BY p.paid_at DESC
         LIMIT 6`,
        [orgId, branchId]
      ),
    ]);

    const statusMap: Record<string, number> = {
      active: 0,
      expiring: 0,
      expired: 0,
      frozen: 0,
      inactive: 0,
    };
    for (const row of memberStatusRows) {
      statusMap[String(row.status)] = Number(row.cnt || 0);
    }

    const totalMembers = Object.values(statusMap).reduce((a, b) => a + b, 0);
    const collectedThisMonth = Number(thisMonthPayRows[0]?.total ?? 0);
    const collectedLastMonth = Number(lastMonthPayRows[0]?.total ?? 0);
    const expensesThisMonth = Number(thisMonthExpRows[0]?.total ?? 0);

    const collMap = new Map(monthlyCollectionsRows.map((r) => [String(r.ym), Number(r.total)]));
    const expMap = new Map(monthlyExpensesRows.map((r) => [String(r.ym), Number(r.total)]));
    const newMemMap = new Map(monthlyNewMembersRows.map((r) => [String(r.ym), Number(r.cnt)]));

    const now = startOfMonth(new Date());
    const revenueTrend = Array.from({ length: 6 }, (_, i) => {
      const d = subMonths(now, 5 - i);
      const ym = format(d, "yyyy-MM");
      const collections = collMap.get(ym) ?? 0;
      const expenses = expMap.get(ym) ?? 0;
      return {
        monthKey: ym,
        label: format(d, "MMM yy"),
        collections,
        expenses,
        netProfit: collections - expenses,
        newMembers: newMemMap.get(ym) ?? 0,
      };
    });

    const MODE_LABELS: Record<string, string> = {
      upi: "UPI",
      card: "Card",
      cash: "Cash",
      bank_transfer: "Bank Transfer",
      razorpay_link: "Payment Link",
    };

    const STAGE_ORDER = [
      { stage: "new", label: "New Enquiry" },
      { stage: "trial", label: "Trial Pass" },
      { stage: "followup", label: "Follow-up" },
      { stage: "joined", label: "Joined" },
      { stage: "lost", label: "Lost" },
    ];
    const leadMap = new Map(leadFunnelRows.map((r) => [String(r.stage), Number(r.cnt)]));

    res.json({
      kpis: {
        activeMembers: statusMap.active,
        expiringSoon: statusMap.expiring,
        expiredMembers: statusMap.expired,
        frozenMembers: statusMap.frozen,
        totalMembers,
        collectedThisMonth,
        collectedLastMonth,
        expensesThisMonth,
        netProfitThisMonth: collectedThisMonth - expensesThisMonth,
        pendingDues: Number(duesRows[0]?.total_due ?? 0),
        activePtCount: Number(ptRows[0]?.cnt ?? 0),
        openLeadsCount: Number(openLeadsRows[0]?.cnt ?? 0),
      },
      revenueTrend,
      memberStatusBreakdown: [
        { status: "active", label: "Active", count: statusMap.active },
        { status: "expiring", label: "Expiring Soon", count: statusMap.expiring },
        { status: "expired", label: "Expired", count: statusMap.expired },
        { status: "frozen", label: "Frozen", count: statusMap.frozen },
      ],
      paymentModes: paymentModeRows.map((r) => ({
        mode: String(r.payment_mode),
        label: MODE_LABELS[String(r.payment_mode)] ?? String(r.payment_mode),
        amount: Number(r.amount),
        count: Number(r.cnt),
      })),
      planBreakdown: planRows.map((r) => ({
        name: String(r.name),
        subscribers: Number(r.subscribers),
        revenue: Number(r.revenue),
      })),
      leadFunnel: STAGE_ORDER.map((s) => ({
        stage: s.stage,
        label: s.label,
        count: leadMap.get(s.stage) ?? 0,
      })),
      upcomingExpiries: expiringRows,
      recentPayments: recentPaymentsRows,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to load dashboard analytics",
    });
  }
});

export default router;
