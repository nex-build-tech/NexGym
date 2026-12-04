import { Router } from "express";
import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { format, startOfMonth, endOfMonth, parseISO } from "date-fns";
import { z } from "zod";
import { execute, query } from "../db/mysql.js";
import { type AuthedRequest, resolveSession } from "../middleware/auth.js";

const router = Router();

router.get("/", async (req: AuthedRequest, res) => {
  try {
    const session = await resolveSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const monthParam = String(req.query.month || format(new Date(), "yyyy-MM"));
    const baseDate = /^\d{4}-\d{2}$/.test(monthParam)
      ? parseISO(`${monthParam}-01`)
      : new Date();
    const startStr = format(startOfMonth(baseDate), "yyyy-MM-dd");
    const endStr = format(endOfMonth(baseDate), "yyyy-MM-dd");

    const { orgId, branchId } = session;

    const [expiries, trials, followups, ptSessions, tasks, rules, recentMessages] =
      await Promise.all([
        query<RowDataPacket[]>(
          `SELECT ms.id, ms.end_date AS event_date, m.id AS member_id, m.full_name, m.phone, m.member_code,
                  mp.name AS plan_name, ms.balance_due
           FROM member_subscriptions ms
           JOIN members m ON m.id = ms.member_id
           LEFT JOIN membership_plans mp ON mp.id = ms.plan_id
           WHERE ms.org_id = ? AND ms.branch_id = ? AND m.deleted_at IS NULL
             AND ms.end_date BETWEEN ? AND ?
           ORDER BY ms.end_date ASC`,
          [orgId, branchId, startStr, endStr]
        ),
        query<RowDataPacket[]>(
          `SELECT t.id, t.end_date AS event_date, l.id AS lead_id, l.full_name, l.phone,
                  t.duration_days, t.status
           FROM trials t
           JOIN leads l ON l.id = t.lead_id
           WHERE t.org_id = ? AND t.branch_id = ? AND l.deleted_at IS NULL
             AND t.end_date BETWEEN ? AND ?
           ORDER BY t.end_date ASC`,
          [orgId, branchId, startStr, endStr]
        ),
        query<RowDataPacket[]>(
          `SELECT id, next_followup_at AS event_date, full_name, phone, stage, interest
           FROM leads
           WHERE org_id = ? AND branch_id = ? AND deleted_at IS NULL
             AND next_followup_at BETWEEN ? AND ?
           ORDER BY next_followup_at ASC`,
          [orgId, branchId, startStr, endStr]
        ),
        query<RowDataPacket[]>(
          `SELECT ps.id, DATE(ps.scheduled_at) AS event_date, ps.scheduled_at, ps.status,
                  m.full_name AS member_name, m.phone AS member_phone,
                  tr.full_name AS trainer_name
           FROM pt_sessions ps
           JOIN members m ON m.id = ps.member_id
           JOIN trainers tr ON tr.id = ps.trainer_id
           WHERE ps.org_id = ? AND ps.branch_id = ?
             AND DATE(ps.scheduled_at) BETWEEN ? AND ?
           ORDER BY ps.scheduled_at ASC`,
          [orgId, branchId, startStr, endStr]
        ),
        query<RowDataPacket[]>(
          `SELECT id, title, task_type, due_date, status, related_member_id, related_lead_id
           FROM tasks
           WHERE org_id = ? AND branch_id = ?
             AND due_date BETWEEN ? AND ?
           ORDER BY status ASC, due_date ASC`,
          [orgId, branchId, startStr, endStr]
        ),
        query<RowDataPacket[]>(
          `SELECT id, rule_key, title, trigger_offset_days, is_enabled, create_task
           FROM reminders_rules
           WHERE org_id = ? AND branch_id = ?
           ORDER BY trigger_offset_days ASC`,
          [orgId, branchId]
        ),
        query<RowDataPacket[]>(
          `SELECT id, channel, recipient_phone, template_name, body, status, created_at
           FROM message_log
           WHERE org_id = ? AND branch_id = ?
           ORDER BY created_at DESC
           LIMIT 15`,
          [orgId, branchId]
        ),
      ]);

    type CalendarEvent = {
      id: string;
      date: string;
      type: "expiry" | "trial" | "followup" | "pt" | "task";
      title: string;
      subtitle: string;
      phone?: string;
      memberId?: string;
      status?: string;
    };

    const events: CalendarEvent[] = [
      ...expiries.map((r) => ({
        id: `exp-${r.id}`,
        date: format(new Date(r.event_date), "yyyy-MM-dd"),
        type: "expiry" as const,
        title: `${r.full_name} · Renewal Due`,
        subtitle: `${r.plan_name ?? "Membership"} (${r.member_code})`,
        phone: String(r.phone),
        memberId: String(r.member_id),
      })),
      ...trials.map((r) => ({
        id: `trl-${r.id}`,
        date: format(new Date(r.event_date), "yyyy-MM-dd"),
        type: "trial" as const,
        title: `${r.full_name} · Trial Ends`,
        subtitle: `${r.duration_days}-day trial (${r.status})`,
        phone: String(r.phone),
      })),
      ...followups.map((r) => ({
        id: `flw-${r.id}`,
        date: format(new Date(r.event_date), "yyyy-MM-dd"),
        type: "followup" as const,
        title: `${r.full_name} · Lead Follow-up`,
        subtitle: `${r.interest || "Membership enquiry"} (${r.stage})`,
        phone: String(r.phone),
      })),
      ...ptSessions.map((r) => ({
        id: `pt-${r.id}`,
        date: format(new Date(r.event_date), "yyyy-MM-dd"),
        type: "pt" as const,
        title: `${r.member_name} · PT Session`,
        subtitle: `Trainer: ${r.trainer_name} (${r.status})`,
        phone: String(r.member_phone),
      })),
      ...tasks.map((r) => ({
        id: `tsk-${r.id}`,
        date: format(new Date(r.due_date), "yyyy-MM-dd"),
        type: "task" as const,
        title: String(r.title),
        subtitle: `Task · ${r.task_type}`,
        status: String(r.status),
      })),
    ];

    res.json({
      month: format(baseDate, "yyyy-MM"),
      events,
      tasks,
      rules,
      recentMessages,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load calendar" });
  }
});

router.patch("/rules/:id", async (req: AuthedRequest, res) => {
  try {
    const session = await resolveSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const { is_enabled } = req.body as { is_enabled: boolean };
    await execute(
      `UPDATE reminders_rules SET is_enabled = ? WHERE id = ? AND org_id = ? AND branch_id = ?`,
      [is_enabled ? 1 : 0, String(req.params.id), session.orgId, session.branchId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to update rule" });
  }
});

router.patch("/tasks/:id", async (req: AuthedRequest, res) => {
  try {
    const session = await resolveSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const { status } = req.body as { status: "pending" | "done" };
    await execute(
      `UPDATE tasks SET status = ?, completed_at = IF(? = 'done', NOW(), NULL)
       WHERE id = ? AND org_id = ? AND branch_id = ?`,
      [status, status, String(req.params.id), session.orgId, session.branchId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to update task" });
  }
});

const RemindSchema = z.object({
  phone: z.string().min(8),
  memberId: z.string().optional(),
  templateName: z.string().default("Renewal Reminder"),
  body: z.string().min(3),
  channel: z.enum(["whatsapp", "sms"]).default("whatsapp"),
});

router.post("/remind", async (req: AuthedRequest, res) => {
  try {
    const session = await resolveSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const parsed = RemindSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid reminder payload" });
      return;
    }
    const d = parsed.data;
    const id = randomUUID();
    await execute(
      `INSERT INTO message_log
        (id, org_id, branch_id, member_id, channel, recipient_phone, template_name, body, status, sent_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'sent', NOW())`,
      [
        id,
        session.orgId,
        session.branchId,
        d.memberId ?? null,
        d.channel,
        d.phone,
        d.templateName,
        d.body,
      ]
    );
    res.status(201).json({ ok: true, id });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to send reminder" });
  }
});

export default router;
