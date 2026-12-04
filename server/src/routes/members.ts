import { Router } from "express";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { RowDataPacket } from "mysql2/promise";
import { addDays, format, parseISO } from "date-fns";
import { z } from "zod";
import { execute, query } from "../db/mysql.js";
import { type AuthedRequest, requirePermission } from "../middleware/auth.js";

const router = Router();

function normalizeIndianPhone(phone: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10 && /^[6-9]/.test(digits)) return digits;
  if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  return null;
}

function saveMemberPhoto(memberId: string, dataUrl?: string | null): string | null {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return null;
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!match) return null;
  const ext = match[1].toLowerCase() === "jpeg" ? "jpg" : match[1].toLowerCase();
  const dir = path.resolve(process.cwd(), "uploads", "members");
  fs.mkdirSync(dir, { recursive: true });
  const filename = `${memberId}-${Date.now()}.${ext}`;
  fs.writeFileSync(path.join(dir, filename), Buffer.from(match[2], "base64"));
  return `/uploads/members/${filename}`;
}

const CreateMemberSchema = z.object({
  full_name: z.string().min(2, "Name is required").max(120),
  phone: z.string().min(10, "Valid 10-digit mobile number required"),
  email: z.string().email().optional().or(z.literal("")),
  gender: z.enum(["male", "female", "other"]).optional(),
  dob: z.string().optional().or(z.literal("")),
  emergency_contact_name: z.string().max(120).optional().or(z.literal("")),
  emergency_contact_phone: z.string().max(20).optional().or(z.literal("")),
  address: z.string().max(300).optional().or(z.literal("")),
  goals: z.string().max(200).optional().or(z.literal("")),
  notes: z.string().max(500).optional().or(z.literal("")),
  plan_id: z.string().optional().or(z.literal("")),
  start_date: z.string().optional().or(z.literal("")),
  photo_data_url: z.string().optional().or(z.literal("")),
});

router.get("/", requirePermission("members:read"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const search = String(req.query.q ?? "").trim();
    const status = String(req.query.status ?? "all").trim();

    let sql = `
      SELECT m.id, m.org_id, m.branch_id, m.member_code, m.full_name, m.phone, m.email,
             m.photo_url, m.status, m.created_at,
             ms.plan_id, mp.name AS plan_name, ms.start_date, ms.end_date,
             COALESCE(ms.frozen_days, 0) AS frozen_days,
             COALESCE(ms.balance_due, 0) AS balance_due
      FROM members m
      LEFT JOIN member_subscriptions ms
        ON ms.id = (
          SELECT ms2.id FROM member_subscriptions ms2
          WHERE ms2.member_id = m.id
          ORDER BY ms2.end_date DESC, ms2.created_at DESC
          LIMIT 1
        )
      LEFT JOIN membership_plans mp ON mp.id = ms.plan_id
      WHERE m.org_id = ? AND m.branch_id = ? AND m.deleted_at IS NULL
    `;
    const params: (string | number)[] = [session.orgId, session.branchId];

    if (status !== "all") {
      sql += " AND m.status = ?";
      params.push(status);
    }
    if (search) {
      sql += " AND (m.full_name LIKE ? OR m.phone LIKE ? OR m.member_code LIKE ?)";
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    sql += " ORDER BY m.created_at DESC LIMIT 500";

    const members = await query<RowDataPacket[]>(sql, params);
    res.json({ members });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load members" });
  }
});

router.post("/", requirePermission("members:write"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const parsed = CreateMemberSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid member data" });
      return;
    }

    const normalizedPhone = normalizeIndianPhone(parsed.data.phone);
    if (!normalizedPhone) {
      res.status(400).json({ error: "Enter a valid 10-digit Indian mobile number (starts with 6-9)." });
      return;
    }

    const dup = await query<RowDataPacket[]>(
      `SELECT id FROM members WHERE org_id = ? AND phone = ? AND deleted_at IS NULL LIMIT 1`,
      [session.orgId, normalizedPhone]
    );
    if (dup.length > 0) {
      res.status(409).json({ error: `Member with phone ${normalizedPhone} already exists.` });
      return;
    }

    const memberId = randomUUID();
    const memberCode = `PHF-${Math.floor(1000 + Math.random() * 9000)}`;
    const photoUrl = saveMemberPhoto(memberId, parsed.data.photo_data_url);

    await execute(
      `INSERT INTO members (
        id, org_id, branch_id, member_code, full_name, phone, email, photo_url,
        emergency_contact_name, emergency_contact_phone, dob, gender, address, goals, notes, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [
        memberId,
        session.orgId,
        session.branchId,
        memberCode,
        parsed.data.full_name.trim(),
        normalizedPhone,
        parsed.data.email || null,
        photoUrl,
        parsed.data.emergency_contact_name || null,
        parsed.data.emergency_contact_phone || null,
        parsed.data.dob || null,
        parsed.data.gender || null,
        parsed.data.address || null,
        parsed.data.goals || null,
        parsed.data.notes || null,
      ]
    );

    if (parsed.data.plan_id) {
      const plans = await query<RowDataPacket[]>(
        `SELECT id, duration_days, price_inr, gst_percent FROM membership_plans WHERE id = ? AND org_id = ? LIMIT 1`,
        [parsed.data.plan_id, session.orgId]
      );
      if (plans[0]) {
        const startDate = parsed.data.start_date ? new Date(parsed.data.start_date) : new Date();
        const endDate = addDays(startDate, Number(plans[0].duration_days));
        const gst = Number(((Number(plans[0].price_inr) * Number(plans[0].gst_percent)) / 100).toFixed(2));
        const net = Number(plans[0].price_inr) + gst;

        await execute(
          `INSERT INTO member_subscriptions (
            id, org_id, branch_id, member_id, plan_id, start_date, end_date, status,
            total_fee, discount_amount, gst_amount, net_payable, amount_paid, balance_due
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, 0, ?, ?, 0, ?)`,
          [
            randomUUID(),
            session.orgId,
            session.branchId,
            memberId,
            String(plans[0].id),
            format(startDate, "yyyy-MM-dd"),
            format(endDate, "yyyy-MM-dd"),
            Number(plans[0].price_inr),
            gst,
            net,
            net,
          ]
        );
      }
    }

    await execute(
      `INSERT INTO audit_log (id, org_id, branch_id, actor_id, action, entity_type, entity_id, metadata)
       VALUES (?, ?, ?, ?, 'member.create', 'member', ?, ?)`,
      [randomUUID(), session.orgId, session.branchId, session.userId, memberId, JSON.stringify({ full_name: parsed.data.full_name })]
    );

    res.status(201).json({ id: memberId, member_code: memberCode });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to create member" });
  }
});

router.get("/:id", requirePermission("members:read"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const id = String(req.params.id);
    const members = await query<RowDataPacket[]>(
      `SELECT * FROM members WHERE id = ? AND org_id = ? AND deleted_at IS NULL LIMIT 1`,
      [id, session.orgId]
    );
    if (!members[0]) {
      res.status(404).json({ error: "Member not found" });
      return;
    }

    const subscriptions = await query<RowDataPacket[]>(
      `SELECT ms.*, mp.name AS plan_name
       FROM member_subscriptions ms
       JOIN membership_plans mp ON mp.id = ms.plan_id
       WHERE ms.member_id = ? AND ms.org_id = ?
       ORDER BY ms.created_at DESC`,
      [id, session.orgId]
    );

    const payments = await query<RowDataPacket[]>(
      `SELECT p.*, r.receipt_number
       FROM payments p
       LEFT JOIN receipts r ON r.payment_id = p.id
       WHERE p.member_id = ? AND p.org_id = ?
       ORDER BY p.paid_at DESC`,
      [id, session.orgId]
    );

    res.json({ member: members[0], subscriptions, payments });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to load member" });
  }
});

router.patch("/:id", requirePermission("members:write"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const id = String(req.params.id);
    const body = req.body as Record<string, unknown>;

    if (body.action === "freeze") {
      const days = Number(body.days) || 15;
      await execute(`UPDATE members SET status = 'frozen' WHERE id = ? AND org_id = ?`, [id, session.orgId]);
      const latestSub = await query<RowDataPacket[]>(
        `SELECT id, end_date FROM member_subscriptions WHERE member_id = ? ORDER BY end_date DESC LIMIT 1`,
        [id]
      );
      if (latestSub[0]) {
        const newEnd = format(addDays(parseISO(String(latestSub[0].end_date)), days), "yyyy-MM-dd");
        await execute(
          `UPDATE member_subscriptions SET status = 'frozen', frozen_days = frozen_days + ?, frozen_at = NOW(), end_date = ? WHERE id = ?`,
          [days, newEnd, String(latestSub[0].id)]
        );
      }
      res.json({ ok: true, status: "frozen" });
      return;
    }

    if (body.action === "unfreeze") {
      await execute(`UPDATE members SET status = 'active' WHERE id = ? AND org_id = ?`, [id, session.orgId]);
      await execute(`UPDATE member_subscriptions SET status = 'active', frozen_at = NULL WHERE member_id = ? AND status = 'frozen'`, [id]);
      res.json({ ok: true, status: "active" });
      return;
    }

    if (body.action === "transfer_branch") {
      await execute(`UPDATE members SET branch_id = ? WHERE id = ? AND org_id = ?`, [String(body.target_branch_id), id, session.orgId]);
      res.json({ ok: true });
      return;
    }

    if (body.action === "deactivate" || body.action === "activate") {
      const nextStatus = body.action === "deactivate" ? "inactive" : "active";
      await execute(`UPDATE members SET status = ? WHERE id = ? AND org_id = ?`, [nextStatus, id, session.orgId]);
      res.json({ ok: true, status: nextStatus });
      return;
    }

    if (body.action === "renew") {
      const plans = await query<RowDataPacket[]>(
        `SELECT id, duration_days, price_inr, gst_percent FROM membership_plans WHERE id = ? AND org_id = ? LIMIT 1`,
        [String(body.plan_id), session.orgId]
      );
      if (!plans[0]) {
        res.status(404).json({ error: "Plan not found" });
        return;
      }
      const plan = plans[0];
      const start = parseISO(String(body.start_date || new Date().toISOString().slice(0, 10)));
      const end = addDays(start, Number(plan.duration_days));
      const gst = Number(((Number(plan.price_inr) * Number(plan.gst_percent)) / 100).toFixed(2));
      const net = Number(plan.price_inr) + gst;

      await execute(
        `INSERT INTO member_subscriptions (
          id, org_id, branch_id, member_id, plan_id, start_date, end_date, status,
          total_fee, discount_amount, gst_amount, net_payable, amount_paid, balance_due
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, 0, ?, ?, 0, ?)`,
        [
          randomUUID(),
          session.orgId,
          session.branchId,
          id,
          String(plan.id),
          format(start, "yyyy-MM-dd"),
          format(end, "yyyy-MM-dd"),
          Number(plan.price_inr),
          gst,
          net,
          net,
        ]
      );
      await execute(`UPDATE members SET status = 'active' WHERE id = ? AND org_id = ?`, [id, session.orgId]);
      res.json({ ok: true });
      return;
    }

    await execute(
      `UPDATE members SET
        full_name = COALESCE(?, full_name),
        phone = COALESCE(?, phone),
        email = ?,
        emergency_contact_name = ?,
        emergency_contact_phone = ?,
        address = ?,
        goals = ?,
        notes = ?
       WHERE id = ? AND org_id = ?`,
      [
        body.full_name ? String(body.full_name) : null,
        body.phone ? normalizeIndianPhone(String(body.phone)) : null,
        body.email ? String(body.email) : null,
        body.emergency_contact_name ? String(body.emergency_contact_name) : null,
        body.emergency_contact_phone ? String(body.emergency_contact_phone) : null,
        body.address ? String(body.address) : null,
        body.goals ? String(body.goals) : null,
        body.notes ? String(body.notes) : null,
        id,
        session.orgId,
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Failed to update member" });
  }
});

router.post("/import", requirePermission("members:import"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const rows = (req.body?.rows ?? []) as Array<{
      full_name: string;
      phone: string;
      plan_name?: string;
      join_date?: string;
      expiry_date?: string;
      balance_due?: number;
    }>;

    const existingRows = await query<RowDataPacket[]>(
      `SELECT phone FROM members WHERE org_id = ? AND deleted_at IS NULL`,
      [session.orgId]
    );
    const existingPhones = new Set(existingRows.map((r) => String(r.phone)));
    const seen = new Set<string>();
    const errors: { row: number; name: string; phone: string; reason: string }[] = [];
    let imported = 0;

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const normalized = normalizeIndianPhone(String(r.phone ?? ""));
      if (!normalized || !r.full_name || r.full_name.trim().length < 2) {
        errors.push({ row: i + 1, name: r.full_name ?? "", phone: r.phone ?? "", reason: "Invalid name or mobile" });
        continue;
      }
      if (existingPhones.has(normalized) || seen.has(normalized)) {
        errors.push({ row: i + 1, name: r.full_name, phone: normalized, reason: "Duplicate mobile" });
        continue;
      }
      seen.add(normalized);
      const memberId = randomUUID();
      const memberCode = `PHF-${Math.floor(1000 + Math.random() * 9000)}`;
      const today = new Date().toISOString().slice(0, 10);
      const status = r.expiry_date && r.expiry_date < today ? "expired" : "active";

      await execute(
        `INSERT INTO members (id, org_id, branch_id, member_code, full_name, phone, status) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [memberId, session.orgId, session.branchId, memberCode, r.full_name.trim(), normalized, status]
      );
      imported++;
    }

    res.json({ imported, skipped: errors.length, errors });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Bulk import failed" });
  }
});

router.post("/:id/photo", requirePermission("members:write"), async (req: AuthedRequest, res) => {
  try {
    const session = req.session!;
    const id = String(req.params.id);
    const dataUrl = String(req.body?.photo_data_url ?? "");
    const photoUrl = saveMemberPhoto(id, dataUrl);
    if (!photoUrl) {
      res.status(400).json({ error: "Please upload a valid PNG, JPG, or WebP image." });
      return;
    }
    await execute(`UPDATE members SET photo_url = ? WHERE id = ? AND org_id = ?`, [
      photoUrl,
      id,
      session.orgId,
    ]);
    res.json({ photo_url: photoUrl });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Photo upload failed" });
  }
});

export default router;
