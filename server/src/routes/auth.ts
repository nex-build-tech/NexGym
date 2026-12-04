import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { RowDataPacket } from "mysql2/promise";
import { query } from "../db/mysql.js";
import { DEMO_BRANCHES } from "../db/seed-constants.js";
import {
  BRANCH_COOKIE,
  ROLE_COOKIE,
  USER_COOKIE,
  resolveSession,
} from "../middleware/auth.js";

const router = Router();

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

router.get("/me", async (req, res) => {
  try {
    const session = await resolveSession(req);
    if (!session) {
      res.status(401).json({ error: "Not authenticated" });
      return;
    }
    const branches = await query<RowDataPacket[]>(
      `SELECT id, org_id, name, code, city, receipt_prefix, is_active
       FROM branches WHERE org_id = ? AND deleted_at IS NULL AND is_active = 1
       ORDER BY created_at ASC`,
      [session.orgId]
    );
    res.json({ session, branches });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Failed to load session",
    });
  }
});

router.post("/login", async (req, res) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Valid email and password are required." });
    return;
  }

  try {
    const rows = await query<RowDataPacket[]>(
      `SELECT p.id, p.password_hash, m.branch_id
       FROM profiles p
       LEFT JOIN memberships m ON m.user_id = p.id AND m.is_active = 1
       WHERE p.email = ? LIMIT 1`,
      [parsed.data.email.trim().toLowerCase()]
    );
    const user = rows[0];
    if (!user || !user.password_hash) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    const ok = await bcrypt.compare(
      parsed.data.password,
      String(user.password_hash)
    );
    if (!ok) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    res.clearCookie(ROLE_COOKIE, { path: "/" });
    res.cookie(USER_COOKIE, String(user.id), {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    if (user.branch_id) {
      res.cookie(BRANCH_COOKIE, String(user.branch_id), {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : "Login failed",
    });
  }
});

const DemoSchema = z.object({
  role: z.enum(["owner", "manager", "front_desk", "trainer", "super_admin"]).optional(),
  branchId: z.string().optional(),
});

router.post("/demo", (req, res) => {
  const parsed = DemoSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request" });
    return;
  }
  if (parsed.data.role) {
    res.clearCookie(USER_COOKIE, { path: "/" });
    res.cookie(ROLE_COOKIE, parsed.data.role, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }
  if (parsed.data.branchId) {
    const valid = DEMO_BRANCHES.find((b) => b.id === parsed.data.branchId);
    if (valid) {
      res.cookie(BRANCH_COOKIE, valid.id, {
        path: "/",
        httpOnly: true,
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
    }
  }
  res.json({ ok: true });
});

router.post("/logout", (_req, res) => {
  res.clearCookie(USER_COOKIE, { path: "/" });
  res.clearCookie(ROLE_COOKIE, { path: "/" });
  res.clearCookie(BRANCH_COOKIE, { path: "/" });
  res.json({ ok: true });
});

export default router;
