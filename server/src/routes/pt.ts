import { Router } from "express";
import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import bcrypt from "bcryptjs";
import { addDays, format } from "date-fns";
import { z } from "zod";
import { execute, query } from "../db/mysql.js";
import { type AuthedRequest, resolveSession } from "../middleware/auth.js";

const router = Router();

async function resolveTrainerId(orgId: string, userId: string, fullName: string, phone: string | null) {
  const digits = (phone || "").replace(/\D/g, "").slice(-10);
  const rows = await query<RowDataPacket[]>(
    `SELECT id FROM trainers
     WHERE org_id = ? AND deleted_at IS NULL
       AND (user_id = ? OR full_name = ? OR (? <> '' AND REPLACE(phone, '+91 ', '') LIKE ?))
     LIMIT 1`,
    [orgId, userId, fullName, digits, `%${digits}`]
  );
  return rows[0] ? String(rows[0].id) : null;
}

router.get("/", async (req: AuthedRequest, res) => {
  try {
    const session = await resolveSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const { orgId, branchId } = session;
    const isTrainer = session.role === "trainer";
    const trainerId = isTrainer
      ? await resolveTrainerId(orgId, session.userId, session.fullName, session.phone)
      : null;

    if (isTrainer && !trainerId) {
      res.json({ trainers: [], packages: [], enrollments: [], payouts: [], sessions: [] });
      return;
    }

    const trainerFilter = isTrainer ? "AND id = ?" : "";
    const enrFilter = isTrainer ? "AND pe.trainer_id = ?" : "";
    const payFilter = isTrainer ? "AND cp.trainer_id = ?" : "";
    const sessFilter = isTrainer ? "AND ps.trainer_id = ?" : "";

    const baseParams = isTrainer ? [orgId, branchId, trainerId!] : [orgId, branchId];

    const [trainers, packages, enrollments, payouts, sessions] = await Promise.all([
      query<RowDataPacket[]>(
        `SELECT id, full_name, phone, specialization, commission_type, commission_value, is_active
         FROM trainers
         WHERE org_id = ? AND branch_id = ? AND deleted_at IS NULL ${trainerFilter}
         ORDER BY full_name ASC`,
        baseParams
      ),
      query<RowDataPacket[]>(
        `SELECT id, name, sessions_count, validity_days, fee_inr
         FROM pt_packages
         WHERE org_id = ? AND branch_id = ? AND is_active = 1
         ORDER BY fee_inr ASC`,
        [orgId, branchId]
      ),
      query<RowDataPacket[]>(
        `SELECT pe.id, pe.sessions_total, pe.sessions_used, pe.fee_paid, pe.start_date, pe.end_date, pe.status,
                m.id AS member_id, m.full_name AS member_name, m.member_code, m.phone AS member_phone,
                tr.full_name AS trainer_name,
                pp.name AS package_name
         FROM pt_enrollments pe
         JOIN members m ON m.id = pe.member_id
         JOIN trainers tr ON tr.id = pe.trainer_id
         JOIN pt_packages pp ON pp.id = pe.package_id
         WHERE pe.org_id = ? AND pe.branch_id = ? ${enrFilter}
         ORDER BY pe.created_at DESC
         LIMIT 100`,
        baseParams
      ),
      query<RowDataPacket[]>(
        `SELECT cp.id, cp.month_key, cp.total_sessions, cp.gross_pt_fee, cp.commission_amount, cp.status,
                tr.full_name AS trainer_name
         FROM commission_payouts cp
         JOIN trainers tr ON tr.id = cp.trainer_id
         WHERE cp.org_id = ? AND cp.branch_id = ? ${payFilter}
         ORDER BY cp.month_key DESC, tr.full_name ASC
         LIMIT 50`,
        baseParams
      ),
      query<RowDataPacket[]>(
        `SELECT ps.id, ps.scheduled_at, ps.completed_at, ps.status, ps.notes,
                m.full_name AS member_name, m.member_code,
                tr.full_name AS trainer_name
         FROM pt_sessions ps
         JOIN members m ON m.id = ps.member_id
         JOIN trainers tr ON tr.id = ps.trainer_id
         WHERE ps.org_id = ? AND ps.branch_id = ? ${sessFilter}
         ORDER BY COALESCE(ps.completed_at, ps.scheduled_at) DESC
         LIMIT 50`,
        baseParams
      ),
    ]);

    res.json({ trainers, packages, enrollments, payouts, sessions });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load PT data" });
  }
});

const AddTrainerSchema = z.object({
  full_name: z.string().min(2).max(120),
  phone: z.string().min(10).max(20),
  email: z.string().email().optional().or(z.literal("")),
  password: z.string().min(4).optional().or(z.literal("")),
  specialization: z.string().max(150).optional().or(z.literal("")),
  commission_type: z.enum(["percentage", "fixed_per_session"]).default("percentage"),
  commission_value: z.coerce.number().min(0).max(50000),
});

router.post("/trainers", async (req: AuthedRequest, res) => {
  try {
    const session = await resolveSession(req);
    if (!session || !["super_admin", "owner", "manager"].includes(session.role)) {
      res.status(403).json({ error: "Only owners or managers can add trainers." });
      return;
    }

    const parsed = AddTrainerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid trainer data" });
      return;
    }

    const d = parsed.data;
    let userId: string | null = null;

    if (d.email && d.password) {
      const email = d.email.trim().toLowerCase();
      const existing = await query<RowDataPacket[]>(
        `SELECT id FROM profiles WHERE email = ? LIMIT 1`,
        [email]
      );
      if (existing.length > 0) {
        res.status(409).json({ error: `A user with email ${email} already exists.` });
        return;
      }
      userId = randomUUID();
      const hash = await bcrypt.hash(d.password, 10);
      await execute(
        `INSERT INTO profiles (id, full_name, phone, email, password_hash, is_super_admin)
         VALUES (?, ?, ?, ?, ?, 0)`,
        [userId, d.full_name.trim(), d.phone.trim(), email, hash]
      );
      await execute(
        `INSERT INTO memberships (id, user_id, org_id, branch_id, role, is_active)
         VALUES (?, ?, ?, ?, 'trainer', 1)`,
        [randomUUID(), userId, session.orgId, session.branchId]
      );
    }

    const trainerId = randomUUID();
    await execute(
      `INSERT INTO trainers
        (id, org_id, branch_id, user_id, full_name, phone, specialization, commission_type, commission_value, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        trainerId,
        session.orgId,
        session.branchId,
        userId,
        d.full_name.trim(),
        d.phone.trim(),
        d.specialization?.trim() || "Personal Training",
        d.commission_type,
        d.commission_value,
      ]
    );

    res.status(201).json({ ok: true, id: trainerId });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to add trainer" });
  }
});

const EnrollSchema = z.object({
  member_id: z.string().min(1),
  trainer_id: z.string().min(1),
  package_id: z.string().min(1),
});

router.post("/enroll", async (req: AuthedRequest, res) => {
  try {
    const session = await resolveSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const parsed = EnrollSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "Select member, trainer, and package." });
      return;
    }
    const d = parsed.data;
    const pkgRows = await query<RowDataPacket[]>(
      `SELECT sessions_count, validity_days, fee_inr FROM pt_packages WHERE id = ? LIMIT 1`,
      [d.package_id]
    );
    const pkg = pkgRows[0];
    if (!pkg) {
      res.status(404).json({ error: "PT package not found" });
      return;
    }
    const start = format(new Date(), "yyyy-MM-dd");
    const end = format(addDays(new Date(), Number(pkg.validity_days)), "yyyy-MM-dd");
    const id = randomUUID();
    await execute(
      `INSERT INTO pt_enrollments
        (id, org_id, branch_id, member_id, trainer_id, package_id, sessions_total, sessions_used, fee_paid, start_date, end_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'active')`,
      [id, session.orgId, session.branchId, d.member_id, d.trainer_id, d.package_id, pkg.sessions_count, pkg.fee_inr, start, end]
    );
    res.status(201).json({ ok: true, id });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to enroll PT" });
  }
});

router.post("/enrollments/:id/log-session", async (req: AuthedRequest, res) => {
  try {
    const session = await resolveSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const enrId = String(req.params.id);
    const { notes } = (req.body || {}) as { notes?: string };
    const rows = await query<RowDataPacket[]>(
      `SELECT id, trainer_id, member_id, sessions_total, sessions_used
       FROM pt_enrollments WHERE id = ? AND org_id = ? AND branch_id = ? LIMIT 1`,
      [enrId, session.orgId, session.branchId]
    );
    const enr = rows[0];
    if (!enr) {
      res.status(404).json({ error: "Enrollment not found" });
      return;
    }
    const nextUsed = Number(enr.sessions_used) + 1;
    const nextStatus = nextUsed >= Number(enr.sessions_total) ? "completed" : "active";

    await execute(
      `INSERT INTO pt_sessions (id, org_id, branch_id, enrollment_id, trainer_id, member_id, scheduled_at, completed_at, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW(), 'completed', ?)`,
      [randomUUID(), session.orgId, session.branchId, enrId, enr.trainer_id, enr.member_id, notes?.trim() || null]
    );
    await execute(
      `UPDATE pt_enrollments SET sessions_used = ?, status = ? WHERE id = ?`,
      [nextUsed, nextStatus, enrId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to log session" });
  }
});

export default router;
