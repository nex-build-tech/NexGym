import { Router } from "express";
import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { z } from "zod";
import { execute, query } from "../db/mysql.js";
import { type AuthedRequest, requirePermission } from "../middleware/auth.js";

const router = Router();

const PlanSchema = z.object({
  name: z.string().min(2, "Plan name is required").max(120),
  description: z.string().max(400).optional().or(z.literal("")),
  duration_days: z.coerce.number().int().min(1).max(1825),
  price_inr: z.coerce.number().min(0).max(500000),
  gst_percent: z.coerce.number().min(0).max(28).default(18),
  includes_pt: z.boolean().default(false),
  pt_sessions_count: z.coerce.number().int().min(0).max(500).default(0),
});

router.get("/", requirePermission("plans:read"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const includeInactive = req.query.includeInactive === "1";

    const plans = await query<RowDataPacket[]>(
      `SELECT mp.id, mp.org_id, mp.branch_id, mp.name, mp.description,
              mp.duration_days, mp.price_inr, mp.gst_percent,
              mp.includes_pt, mp.pt_sessions_count, mp.is_active,
              COUNT(DISTINCT CASE WHEN ms.status IN ('active', 'expiring') THEN ms.member_id END) AS active_members
       FROM membership_plans mp
       LEFT JOIN member_subscriptions ms
         ON ms.plan_id = mp.id AND ms.org_id = mp.org_id AND ms.branch_id = mp.branch_id
       WHERE mp.org_id = ? AND mp.branch_id = ? AND mp.deleted_at IS NULL
         ${includeInactive ? "" : "AND mp.is_active = 1"}
       GROUP BY mp.id
       ORDER BY mp.is_active DESC, mp.duration_days ASC`,
      [session.orgId, session.branchId]
    );
    res.json({ plans });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load plans" });
  }
});

router.post("/", requirePermission("plans:write"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const parsed = PlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid plan details" });
      return;
    }

    const id = randomUUID();
    const d = parsed.data;
    await execute(
      `INSERT INTO membership_plans
        (id, org_id, branch_id, name, description, duration_days, price_inr, gst_percent, includes_pt, pt_sessions_count, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        id,
        session.orgId,
        session.branchId,
        d.name.trim(),
        d.description?.trim() || null,
        d.duration_days,
        d.price_inr,
        d.gst_percent,
        d.includes_pt ? 1 : 0,
        d.includes_pt ? d.pt_sessions_count : 0,
      ]
    );

    res.status(201).json({ id, ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to create plan" });
  }
});

router.patch("/:id", requirePermission("plans:write"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const id = String(req.params.id);
    const body = req.body as Partial<z.infer<typeof PlanSchema>> & { is_active?: boolean };

    if (typeof body.is_active === "boolean") {
      await execute(
        `UPDATE membership_plans SET is_active = ? WHERE id = ? AND org_id = ? AND branch_id = ? AND deleted_at IS NULL`,
        [body.is_active ? 1 : 0, id, session.orgId, session.branchId]
      );
      res.json({ ok: true });
      return;
    }

    const parsed = PlanSchema.safeParse(body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid plan details" });
      return;
    }
    const d = parsed.data;
    await execute(
      `UPDATE membership_plans
       SET name = ?, description = ?, duration_days = ?, price_inr = ?,
           gst_percent = ?, includes_pt = ?, pt_sessions_count = ?
       WHERE id = ? AND org_id = ? AND branch_id = ? AND deleted_at IS NULL`,
      [
        d.name.trim(),
        d.description?.trim() || null,
        d.duration_days,
        d.price_inr,
        d.gst_percent,
        d.includes_pt ? 1 : 0,
        d.includes_pt ? d.pt_sessions_count : 0,
        id,
        session.orgId,
        session.branchId,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to update plan" });
  }
});

router.delete("/:id", requirePermission("plans:write"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    await execute(
      `UPDATE membership_plans SET deleted_at = NOW(), is_active = 0
       WHERE id = ? AND org_id = ? AND branch_id = ? AND deleted_at IS NULL`,
      [String(req.params.id), session.orgId, session.branchId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to archive plan" });
  }
});

export default router;
