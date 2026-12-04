import { Router } from "express";
import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { addDays, format } from "date-fns";
import { z } from "zod";
import { execute, query } from "../db/mysql.js";
import { type AuthedRequest, requirePermission } from "../middleware/auth.js";

const router = Router();

const CreateLeadSchema = z.object({
  full_name: z.string().min(2).max(120),
  phone: z.string().min(10).max(20),
  email: z.string().email().optional().or(z.literal("")),
  source: z.enum(["walk_in", "instagram", "google", "referral", "flyer", "other"]).default("walk_in"),
  interest: z.string().max(150).optional().or(z.literal("")),
  next_followup_at: z.string().optional().or(z.literal("")),
  notes: z.string().max(400).optional().or(z.literal("")),
  trial_days: z.coerce.number().int().min(0).max(14).default(0),
});

router.get("/", requirePermission("leads:read"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const leads = await query<RowDataPacket[]>(
      `SELECT l.id, l.full_name, l.phone, l.email, l.source, l.interest, l.stage,
              l.next_followup_at, l.notes, l.converted_member_id, l.created_at,
              t.id AS trial_id, t.duration_days AS trial_days, t.end_date AS trial_end_date, t.status AS trial_status
       FROM leads l
       LEFT JOIN trials t ON t.id = (
         SELECT t2.id FROM trials t2 WHERE t2.lead_id = l.id ORDER BY t2.created_at DESC LIMIT 1
       )
       WHERE l.org_id = ? AND l.branch_id = ? AND l.deleted_at IS NULL
       ORDER BY l.created_at DESC
       LIMIT 250`,
      [session.orgId, session.branchId]
    );
    res.json({ leads });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load leads" });
  }
});

router.post("/", requirePermission("leads:write"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const parsed = CreateLeadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid lead data" });
      return;
    }

    const d = parsed.data;
    const leadId = randomUUID();
    const stage = d.trial_days > 0 ? "trial" : "new";

    await execute(
      `INSERT INTO leads
        (id, org_id, branch_id, full_name, phone, email, source, interest, stage, next_followup_at, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        leadId,
        session.orgId,
        session.branchId,
        d.full_name.trim(),
        d.phone.trim(),
        d.email?.trim() || null,
        d.source,
        d.interest?.trim() || null,
        stage,
        d.next_followup_at || format(addDays(new Date(), 1), "yyyy-MM-dd"),
        d.notes?.trim() || null,
      ]
    );

    if (d.trial_days > 0) {
      const start = format(new Date(), "yyyy-MM-dd");
      const end = format(addDays(new Date(), d.trial_days), "yyyy-MM-dd");
      await execute(
        `INSERT INTO trials (id, org_id, branch_id, lead_id, duration_days, start_date, end_date, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
        [randomUUID(), session.orgId, session.branchId, leadId, d.trial_days, start, end]
      );
    }

    res.status(201).json({ ok: true, id: leadId });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to create lead" });
  }
});

router.patch("/:id/stage", requirePermission("leads:write"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const { stage } = req.body as { stage: "new" | "trial" | "followup" | "joined" | "lost" };
    await execute(
      `UPDATE leads SET stage = ? WHERE id = ? AND org_id = ? AND branch_id = ? AND deleted_at IS NULL`,
      [stage, String(req.params.id), session.orgId, session.branchId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to update stage" });
  }
});

router.post("/:id/convert", requirePermission("leads:write"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const leadId = String(req.params.id);
    const rows = await query<RowDataPacket[]>(
      `SELECT id, full_name, phone, email, interest, converted_member_id
       FROM leads WHERE id = ? AND org_id = ? AND branch_id = ? AND deleted_at IS NULL LIMIT 1`,
      [leadId, session.orgId, session.branchId]
    );
    const lead = rows[0];
    if (!lead) {
      res.status(404).json({ error: "Lead not found" });
      return;
    }
    if (lead.converted_member_id) {
      res.json({ ok: true, memberId: lead.converted_member_id });
      return;
    }

    const memberId = randomUUID();
    const memberCode = `PHF-${Math.floor(1000 + Math.random() * 9000)}`;
    await execute(
      `INSERT INTO members (id, org_id, branch_id, member_code, full_name, phone, email, goals, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [
        memberId,
        session.orgId,
        session.branchId,
        memberCode,
        lead.full_name,
        lead.phone,
        lead.email || null,
        lead.interest || null,
      ]
    );

    await execute(
      `UPDATE leads SET stage = 'joined', converted_member_id = ? WHERE id = ?`,
      [memberId, leadId]
    );
    await execute(
      `UPDATE trials SET status = 'converted' WHERE lead_id = ? AND status = 'active'`,
      [leadId]
    );

    res.status(201).json({ ok: true, memberId });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to convert lead" });
  }
});

export default router;
