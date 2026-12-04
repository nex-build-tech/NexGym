import { Router } from "express";
import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { addDays, format } from "date-fns";
import { z } from "zod";
import { execute, query } from "../db/mysql.js";
import { type AuthedRequest, requirePermission } from "../middleware/auth.js";

const router = Router();

const CollectFeeSchema = z.object({
  member_id: z.string().min(1, "Select a member"),
  plan_id: z.string().optional().or(z.literal("")),
  amount: z.coerce.number().positive("Payment amount must be greater than 0"),
  discount_amount: z.coerce.number().min(0).default(0),
  payment_mode: z.enum(["upi", "cash", "card", "bank_transfer", "razorpay_link"]),
  reference_no: z.string().max(120).optional().or(z.literal("")),
  notes: z.string().max(400).optional().or(z.literal("")),
});

router.get("/", requirePermission("receipts:read"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const search = String(req.query.q ?? "").trim();
    const mode = String(req.query.mode ?? "all").trim();

    let sql = `
      SELECT r.id, r.receipt_number, r.issued_at, r.payload,
             p.id AS payment_id, p.amount, p.gst_amount, p.cgst_amount, p.sgst_amount,
             p.payment_mode, p.reference_no, p.notes,
             m.id AS member_id, m.full_name AS member_name, m.member_code, m.phone AS member_phone,
             mp.name AS plan_name,
             o.name AS org_name, o.gstin AS org_gstin, o.address AS org_address, o.city AS org_city,
             b.name AS branch_name
      FROM receipts r
      JOIN payments p ON p.id = r.payment_id
      JOIN members m ON m.id = r.member_id
      LEFT JOIN member_subscriptions ms ON ms.id = p.subscription_id
      LEFT JOIN membership_plans mp ON mp.id = ms.plan_id
      JOIN organizations o ON o.id = r.org_id
      JOIN branches b ON b.id = r.branch_id
      WHERE r.org_id = ? AND r.branch_id = ?
    `;
    const params: (string | number)[] = [session.orgId, session.branchId];

    if (mode !== "all") {
      sql += " AND p.payment_mode = ?";
      params.push(mode);
    }
    if (search) {
      sql += " AND (r.receipt_number LIKE ? OR m.full_name LIKE ? OR m.phone LIKE ? OR m.member_code LIKE ?)";
      const like = `%${search}%`;
      params.push(like, like, like, like);
    }
    sql += " ORDER BY r.issued_at DESC LIMIT 200";

    const [receipts, summaryRows] = await Promise.all([
      query<RowDataPacket[]>(sql, params),
      query<RowDataPacket[]>(
        `SELECT
           COALESCE(SUM(CASE WHEN DATE(paid_at) = CURDATE() THEN amount ELSE 0 END), 0) AS today_total,
           COALESCE(SUM(CASE WHEN DATE_FORMAT(paid_at, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m') THEN amount ELSE 0 END), 0) AS month_total,
           COALESCE(SUM(CASE WHEN DATE_FORMAT(paid_at, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m') THEN gst_amount ELSE 0 END), 0) AS month_gst,
           COUNT(CASE WHEN DATE_FORMAT(paid_at, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m') THEN 1 END) AS month_count
         FROM payments
         WHERE org_id = ? AND branch_id = ?`,
        [session.orgId, session.branchId]
      ),
    ]);

    res.json({
      receipts,
      summary: {
        todayTotal: Number(summaryRows[0]?.today_total ?? 0),
        monthTotal: Number(summaryRows[0]?.month_total ?? 0),
        monthGst: Number(summaryRows[0]?.month_gst ?? 0),
        monthCount: Number(summaryRows[0]?.month_count ?? 0),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load receipts" });
  }
});

router.post("/collect", requirePermission("payments:collect"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const parsed = CollectFeeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid payment data" });
      return;
    }

    const d = parsed.data;
    const memberRows = await query<RowDataPacket[]>(
      `SELECT id, full_name, phone, member_code FROM members
       WHERE id = ? AND org_id = ? AND branch_id = ? AND deleted_at IS NULL LIMIT 1`,
      [d.member_id, session.orgId, session.branchId]
    );
    const member = memberRows[0];
    if (!member) {
      res.status(404).json({ error: "Member not found in this branch." });
      return;
    }

    let subscriptionId: string | null = null;
    let gstPercent = 18;
    let planName = "Membership Fee";

    if (d.plan_id) {
      const planRows = await query<RowDataPacket[]>(
        `SELECT id, name, duration_days, price_inr, gst_percent
         FROM membership_plans
         WHERE id = ? AND org_id = ? AND branch_id = ? AND deleted_at IS NULL LIMIT 1`,
        [d.plan_id, session.orgId, session.branchId]
      );
      const plan = planRows[0];
      if (!plan) {
        res.status(404).json({ error: "Selected plan not found." });
        return;
      }
      gstPercent = Number(plan.gst_percent ?? 18);
      planName = String(plan.name);

      const basePrice = Math.max(0, Number(plan.price_inr) - d.discount_amount);
      const gstTotal = Number(((basePrice * gstPercent) / 100).toFixed(2));
      const netPayable = Number((basePrice + gstTotal).toFixed(2));
      const balanceDue = Math.max(0, Number((netPayable - d.amount).toFixed(2)));

      const startDate = format(new Date(), "yyyy-MM-dd");
      const endDate = format(addDays(new Date(), Number(plan.duration_days)), "yyyy-MM-dd");

      subscriptionId = randomUUID();
      await execute(
        `INSERT INTO member_subscriptions
          (id, org_id, branch_id, member_id, plan_id, start_date, end_date, status, total_fee, discount_amount, gst_amount, net_payable, amount_paid, balance_due)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)`,
        [
          subscriptionId,
          session.orgId,
          session.branchId,
          member.id,
          plan.id,
          startDate,
          endDate,
          Number(plan.price_inr),
          d.discount_amount,
          gstTotal,
          netPayable,
          d.amount,
          balanceDue,
        ]
      );

      await execute(
        `UPDATE members SET status = 'active' WHERE id = ? AND org_id = ?`,
        [member.id, session.orgId]
      );
    } else {
      const latestSub = await query<RowDataPacket[]>(
        `SELECT ms.id, ms.amount_paid, ms.balance_due, mp.name AS plan_name, mp.gst_percent
         FROM member_subscriptions ms
         LEFT JOIN membership_plans mp ON mp.id = ms.plan_id
         WHERE ms.member_id = ? AND ms.org_id = ? AND ms.branch_id = ?
         ORDER BY ms.end_date DESC, ms.created_at DESC
         LIMIT 1`,
        [member.id, session.orgId, session.branchId]
      );
      if (latestSub[0]) {
        subscriptionId = String(latestSub[0].id);
        gstPercent = Number(latestSub[0].gst_percent ?? 18);
        planName = String(latestSub[0].plan_name ?? "Balance Payment");
        const newPaid = Number(latestSub[0].amount_paid) + d.amount;
        const newDue = Math.max(0, Number(latestSub[0].balance_due) - d.amount);
        await execute(
          `UPDATE member_subscriptions SET amount_paid = ?, balance_due = ? WHERE id = ?`,
          [newPaid, newDue, subscriptionId]
        );
      }
    }

    // Extract GST inclusive from collected amount
    const baseCollected = Number((d.amount / (1 + gstPercent / 100)).toFixed(2));
    const gstAmount = Number((d.amount - baseCollected).toFixed(2));
    const cgstAmount = Number((gstAmount / 2).toFixed(2));
    const sgstAmount = Number((gstAmount - cgstAmount).toFixed(2));

    const branchRows = await query<RowDataPacket[]>(
      `SELECT receipt_prefix, next_receipt_seq FROM branches WHERE id = ? LIMIT 1`,
      [session.branchId]
    );
    const prefix = String(branchRows[0]?.receipt_prefix || "NG");
    const seq = Number(branchRows[0]?.next_receipt_seq || 1);
    const receiptNumber = `${prefix}-${format(new Date(), "yyyyMM")}-${String(seq).padStart(4, "0")}`;

    await execute(
      `UPDATE branches SET next_receipt_seq = next_receipt_seq + 1 WHERE id = ?`,
      [session.branchId]
    );

    const paymentId = randomUUID();
    await execute(
      `INSERT INTO payments
        (id, org_id, branch_id, member_id, subscription_id, amount, gst_amount, cgst_amount, sgst_amount, payment_mode, reference_no, collected_by, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        paymentId,
        session.orgId,
        session.branchId,
        member.id,
        subscriptionId,
        d.amount,
        gstAmount,
        cgstAmount,
        sgstAmount,
        d.payment_mode,
        d.reference_no?.trim() || null,
        session.userId,
        d.notes?.trim() || null,
      ]
    );

    const receiptId = randomUUID();
    const payload = JSON.stringify({
      planName,
      baseAmount: baseCollected,
      gstPercent,
      cgstAmount,
      sgstAmount,
      totalPaid: d.amount,
      discountAmount: d.discount_amount,
      paymentMode: d.payment_mode,
      referenceNo: d.reference_no?.trim() || null,
    });

    await execute(
      `INSERT INTO receipts (id, org_id, branch_id, payment_id, member_id, receipt_number, payload)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [receiptId, session.orgId, session.branchId, paymentId, member.id, receiptNumber, payload]
    );

    res.status(201).json({ ok: true, receiptId, receiptNumber, paymentId });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to collect payment" });
  }
});

export default router;
