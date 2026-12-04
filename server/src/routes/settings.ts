import { Router } from "express";
import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { execute, query } from "../db/mysql.js";
import { type AuthedRequest, requirePermission } from "../middleware/auth.js";

const router = Router();

router.get("/", requirePermission("settings:manage"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const [orgRows, branches, staff, templates] = await Promise.all([
      query<RowDataPacket[]>(
        `SELECT id, name, slug, gstin, phone, email, address, city, state, receipt_prefix, status
         FROM organizations WHERE id = ? LIMIT 1`,
        [session.orgId]
      ),
      query<RowDataPacket[]>(
        `SELECT id, name, code, city, phone, receipt_prefix, is_active
         FROM branches WHERE org_id = ? AND deleted_at IS NULL ORDER BY created_at ASC`,
        [session.orgId]
      ),
      query<RowDataPacket[]>(
        `SELECT p.id, p.full_name, p.email, p.phone, m.role, m.is_active, b.name AS branch_name
         FROM memberships m
         JOIN profiles p ON p.id = m.user_id
         LEFT JOIN branches b ON b.id = m.branch_id
         WHERE m.org_id = ?
         ORDER BY FIELD(m.role, 'owner', 'manager', 'front_desk', 'trainer', 'super_admin')`,
        [session.orgId]
      ),
      query<RowDataPacket[]>(
        `SELECT id, name, channel, body FROM message_templates
         WHERE org_id = ? AND branch_id = ? ORDER BY name ASC`,
        [session.orgId, session.branchId]
      ),
    ]);

    res.json({
      organization: orgRows[0] ?? null,
      branches,
      staff,
      templates,
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load settings" });
  }
});

const OrgUpdateSchema = z.object({
  name: z.string().min(2).max(150),
  gstin: z.string().max(32).optional().or(z.literal("")),
  phone: z.string().max(32).optional().or(z.literal("")),
  email: z.string().email().optional().or(z.literal("")),
  address: z.string().max(300).optional().or(z.literal("")),
  city: z.string().max(80).optional().or(z.literal("")),
  receipt_prefix: z.string().min(2).max(16).default("NG"),
});

router.patch("/org", requirePermission("settings:manage"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const parsed = OrgUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid organization data" });
      return;
    }
    const d = parsed.data;
    await execute(
      `UPDATE organizations
       SET name = ?, gstin = ?, phone = ?, email = ?, address = ?, city = ?, receipt_prefix = ?
       WHERE id = ?`,
      [
        d.name.trim(),
        d.gstin?.trim() || null,
        d.phone?.trim() || null,
        d.email?.trim() || null,
        d.address?.trim() || null,
        d.city?.trim() || null,
        d.receipt_prefix.trim().toUpperCase(),
        session.orgId,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to update gym profile" });
  }
});

router.post("/branches", requirePermission("settings:manage"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const { name, code, city, phone, receipt_prefix } = req.body as Record<string, string>;
    if (!name || !code) {
      res.status(400).json({ error: "Branch name and code are required." });
      return;
    }
    const id = randomUUID();
    await execute(
      `INSERT INTO branches (id, org_id, name, code, city, phone, receipt_prefix, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        id,
        session.orgId,
        name.trim(),
        code.trim().toUpperCase(),
        city?.trim() || null,
        phone?.trim() || null,
        (receipt_prefix || code.slice(0, 3)).trim().toUpperCase(),
      ]
    );
    res.status(201).json({ ok: true, id });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to create branch" });
  }
});

const AddStaffSchema = z.object({
  full_name: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(10).max(20),
  password: z.string().min(4),
  role: z.enum(["manager", "front_desk", "trainer"]),
  branch_id: z.string().optional().or(z.literal("")),
});

router.post("/staff", requirePermission("settings:manage"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const parsed = AddStaffSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid staff details" });
      return;
    }

    const d = parsed.data;
    const email = d.email.trim().toLowerCase();
    const existing = await query<RowDataPacket[]>(
      `SELECT id FROM profiles WHERE email = ? LIMIT 1`,
      [email]
    );
    if (existing.length > 0) {
      res.status(409).json({ error: `User with email ${email} already exists.` });
      return;
    }

    const userId = randomUUID();
    const hash = await bcrypt.hash(d.password, 10);
    const branchId = d.branch_id || session.branchId;

    await execute(
      `INSERT INTO profiles (id, full_name, phone, email, password_hash, is_super_admin)
       VALUES (?, ?, ?, ?, ?, 0)`,
      [userId, d.full_name.trim(), d.phone.trim(), email, hash]
    );

    await execute(
      `INSERT INTO memberships (id, user_id, org_id, branch_id, role, is_active)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [randomUUID(), userId, session.orgId, branchId, d.role]
    );

    if (d.role === "trainer") {
      await execute(
        `INSERT INTO trainers
          (id, org_id, branch_id, user_id, full_name, phone, specialization, commission_type, commission_value, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 'Personal Training', 'percentage', 40, 1)`,
        [randomUUID(), session.orgId, branchId, userId, d.full_name.trim(), d.phone.trim()]
      );
    }

    res.status(201).json({ ok: true, id: userId });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to add staff user" });
  }
});

router.get("/admin", requirePermission("super_admin:access"), async (_req: AuthedRequest, res) => {
  try {
    const [orgs, saasPlans] = await Promise.all([
      query<RowDataPacket[]>(
        `SELECT o.id, o.name, o.slug, o.city, o.gstin, o.status, o.created_at,
                sp.name AS plan_name, sp.price_inr AS plan_price,
                os.status AS sub_status, os.current_period_end,
                (SELECT COUNT(*) FROM branches b WHERE b.org_id = o.id AND b.deleted_at IS NULL) AS branch_count,
                (SELECT COUNT(*) FROM members m WHERE m.org_id = o.id AND m.deleted_at IS NULL) AS member_count
         FROM organizations o
         LEFT JOIN org_subscriptions os ON os.org_id = o.id
         LEFT JOIN saas_plans sp ON sp.id = os.saas_plan_id
         WHERE o.deleted_at IS NULL
         ORDER BY o.created_at DESC`
      ),
      query<RowDataPacket[]>(
        `SELECT id, slug, name, price_inr, billing_cycle, member_limit, branch_limit FROM saas_plans WHERE is_active = 1`
      ),
    ]);
    res.json({ organizations: orgs, saasPlans });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load admin data" });
  }
});

router.patch("/admin/orgs/:id", requirePermission("super_admin:access"), async (req: AuthedRequest, res) => {
  try {
    const { status } = req.body as { status: "active" | "suspended" };
    await execute(`UPDATE organizations SET status = ? WHERE id = ?`, [
      status,
      String(req.params.id),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to update tenant status" });
  }
});

export default router;
