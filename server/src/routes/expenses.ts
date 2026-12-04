import { Router } from "express";
import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { format, startOfMonth, subMonths } from "date-fns";
import { z } from "zod";
import { execute, query } from "../db/mysql.js";
import { type AuthedRequest, requirePermission } from "../middleware/auth.js";

const router = Router();

const CreateExpenseSchema = z.object({
  category_id: z.string().min(1),
  title: z.string().min(2).max(180),
  amount: z.coerce.number().positive(),
  expense_date: z.string().min(1),
  paid_via: z.enum(["upi", "cash", "card", "bank_transfer"]).default("upi"),
  is_recurring: z.boolean().default(false),
  notes: z.string().max(400).optional().or(z.literal("")),
});

router.get("/", requirePermission("expenses:read"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const { orgId, branchId } = session;

    let [expenses, categories, monthlyExp, monthlyCol] = await Promise.all([
      query<RowDataPacket[]>(
        `SELECT e.id, e.title, e.amount, e.expense_date, e.paid_via, e.is_recurring, e.notes,
                ec.name AS category_name, e.category_id
         FROM expenses e
         LEFT JOIN expense_categories ec ON ec.id = e.category_id
         WHERE e.org_id = ? AND e.branch_id = ? AND e.deleted_at IS NULL
         ORDER BY e.expense_date DESC, e.created_at DESC
         LIMIT 200`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT id, name FROM expense_categories
         WHERE org_id = ? AND branch_id = ?
         ORDER BY name ASC`,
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
        `SELECT DATE_FORMAT(paid_at, '%Y-%m') AS ym, COALESCE(SUM(amount), 0) AS total
         FROM payments
         WHERE org_id = ? AND branch_id = ?
           AND paid_at >= DATE_SUB(DATE_FORMAT(CURDATE(), '%Y-%m-01'), INTERVAL 5 MONTH)
         GROUP BY ym`,
        [orgId, branchId]
      ),
    ]);

    if (categories.length === 0) {
      const defaults = [
        "Rent & Lease",
        "Electricity & Utilities",
        "Staff Salaries",
        "Equipment & Maintenance",
        "Marketing & Ads",
        "Cleaning & Supplies",
      ];
      for (const name of defaults) {
        await execute(
          `INSERT INTO expense_categories (id, org_id, branch_id, name, is_default)
           VALUES (?, ?, ?, ?, 1)`,
          [randomUUID(), orgId, branchId, name]
        );
      }
      categories = await query<RowDataPacket[]>(
        `SELECT id, name FROM expense_categories WHERE org_id = ? AND branch_id = ? ORDER BY name ASC`,
        [orgId, branchId]
      );
    }

    const expMap = new Map(monthlyExp.map((r) => [String(r.ym), Number(r.total)]));
    const colMap = new Map(monthlyCol.map((r) => [String(r.ym), Number(r.total)]));
    const now = startOfMonth(new Date());

    const pnlTrend = Array.from({ length: 6 }, (_, i) => {
      const d = subMonths(now, 5 - i);
      const ym = format(d, "yyyy-MM");
      const collections = colMap.get(ym) ?? 0;
      const exp = expMap.get(ym) ?? 0;
      return {
        label: format(d, "MMM yy"),
        collections,
        expenses: exp,
        netProfit: collections - exp,
      };
    });

    res.json({ expenses, categories, pnlTrend });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load expenses" });
  }
});

router.post("/", requirePermission("expenses:write"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const parsed = CreateExpenseSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid expense" });
      return;
    }
    const d = parsed.data;
    const id = randomUUID();
    await execute(
      `INSERT INTO expenses
        (id, org_id, branch_id, category_id, title, amount, expense_date, paid_via, is_recurring, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        session.orgId,
        session.branchId,
        d.category_id,
        d.title.trim(),
        d.amount,
        d.expense_date,
        d.paid_via,
        d.is_recurring ? 1 : 0,
        d.notes?.trim() || null,
        session.userId,
      ]
    );
    res.status(201).json({ ok: true, id });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to add expense" });
  }
});

router.delete("/:id", requirePermission("expenses:write"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    await execute(
      `UPDATE expenses SET deleted_at = NOW() WHERE id = ? AND org_id = ? AND branch_id = ?`,
      [String(req.params.id), session.orgId, session.branchId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to delete expense" });
  }
});

export default router;
