import type { NextFunction, Request, Response } from "express";
import type { RowDataPacket } from "mysql2/promise";
import { query } from "../db/mysql.js";
import { DEMO_USERS_BY_ROLE, type UserRole } from "../db/seed-constants.js";

export type Permission =
  | "dashboard:view"
  | "members:read"
  | "members:write"
  | "members:import"
  | "plans:read"
  | "plans:write"
  | "payments:collect"
  | "receipts:read"
  | "leads:read"
  | "leads:write"
  | "expenses:read"
  | "expenses:write"
  | "pt:read_all"
  | "pt:read_own"
  | "pt:manage"
  | "settings:manage"
  | "super_admin:access";

const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  super_admin: [
    "dashboard:view", "members:read", "members:write", "members:import",
    "plans:read", "plans:write", "payments:collect", "receipts:read",
    "leads:read", "leads:write", "expenses:read", "expenses:write",
    "pt:read_all", "pt:read_own", "pt:manage", "settings:manage", "super_admin:access",
  ],
  owner: [
    "dashboard:view", "members:read", "members:write", "members:import",
    "plans:read", "plans:write", "payments:collect", "receipts:read",
    "leads:read", "leads:write", "expenses:read", "expenses:write",
    "pt:read_all", "pt:read_own", "pt:manage", "settings:manage",
  ],
  manager: [
    "dashboard:view", "members:read", "members:write", "members:import",
    "plans:read", "plans:write", "payments:collect", "receipts:read",
    "leads:read", "leads:write", "expenses:read", "expenses:write",
    "pt:read_all", "pt:read_own", "pt:manage", "settings:manage",
  ],
  front_desk: [
    "dashboard:view", "members:read", "members:write", "plans:read",
    "payments:collect", "receipts:read", "leads:read", "leads:write", "pt:read_all",
  ],
  trainer: ["dashboard:view", "pt:read_own"],
};

export interface AuthSession {
  userId: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  isSuperAdmin: boolean;
  orgId: string;
  branchId: string;
  orgName: string;
  branchName: string;
  brandColor: string;
  isDemoMode: boolean;
}

export interface AuthedRequest extends Request {
  session?: AuthSession;
}

export const USER_COOKIE = "nexgym_user_id";
export const ROLE_COOKIE = "nexgym_demo_role";
export const BRANCH_COOKIE = "nexgym_demo_branch";

interface SessionRow extends RowDataPacket {
  user_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  is_super_admin: number;
  role: UserRole;
  org_id: string;
  branch_id: string | null;
  org_name: string;
  brand_color: string;
  branch_name: string | null;
}

export async function resolveSession(req: Request): Promise<AuthSession | null> {
  const userIdCookie = req.cookies?.[USER_COOKIE] as string | undefined;
  const roleCookie = req.cookies?.[ROLE_COOKIE] as UserRole | undefined;
  const branchCookie = req.cookies?.[BRANCH_COOKIE] as string | undefined;

  const targetUserId =
    userIdCookie || (roleCookie && DEMO_USERS_BY_ROLE[roleCookie]?.userId) || null;

  if (!targetUserId) return null;

  const rows = await query<SessionRow[]>(
    `SELECT p.id AS user_id, p.full_name, p.email, p.phone, p.is_super_admin,
            m.role, m.org_id, m.branch_id,
            o.name AS org_name, o.brand_color,
            b.name AS branch_name
     FROM profiles p
     JOIN memberships m ON m.user_id = p.id AND m.is_active = 1
     JOIN organizations o ON o.id = m.org_id AND o.deleted_at IS NULL
     LEFT JOIN branches b ON b.id = COALESCE(?, m.branch_id) AND b.org_id = o.id
     WHERE p.id = ?
     LIMIT 1`,
    [branchCookie ?? null, targetUserId]
  );

  const row = rows[0];
  if (!row) return null;

  let activeBranchId = branchCookie || row.branch_id;
  let activeBranchName = row.branch_name;

  if (!activeBranchId) {
    const branches = await query<RowDataPacket[]>(
      `SELECT id, name FROM branches WHERE org_id = ? AND deleted_at IS NULL AND is_active = 1 ORDER BY created_at ASC LIMIT 1`,
      [row.org_id]
    );
    if (branches[0]) {
      activeBranchId = String(branches[0].id);
      activeBranchName = String(branches[0].name);
    }
  }

  return {
    userId: row.user_id,
    fullName: row.full_name,
    email: row.email ?? "",
    phone: row.phone,
    role: row.role,
    isSuperAdmin: Boolean(row.is_super_admin),
    orgId: row.org_id,
    branchId: activeBranchId ?? "",
    orgName: row.org_name,
    branchName: activeBranchName ?? "Main Branch",
    brandColor: row.brand_color || "#C6F432",
    isDemoMode: Boolean(roleCookie && !userIdCookie),
  };
}

export function requirePermission(permission: Permission) {
  return async (req: AuthedRequest, res: Response, next: NextFunction) => {
    try {
      const session = await resolveSession(req);
      if (!session) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      if (!ROLE_PERMISSIONS[session.role]?.includes(permission)) {
        res.status(403).json({ error: `Forbidden: lacks ${permission}` });
        return;
      }
      req.session = session;
      next();
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : "Auth error",
      });
    }
  };
}
