import fs from "node:fs";
import path from "node:path";
import "dotenv/config";
import mysql from "mysql2/promise";
import bcrypt from "bcryptjs";
import { getDatabaseUrl, shouldAllowPublicKeyRetrieval } from "./mysql.js";
import {
  DEMO_BRANCHES,
  DEMO_ORGANIZATION,
  DEMO_SAAS_PLANS,
  DEMO_USERS_BY_ROLE,
  type UserRole,
} from "./seed-constants.js";

async function main() {
  const dbUrl = getDatabaseUrl();
  const parsed = new URL(dbUrl);
  const dbName = parsed.pathname.replace(/^\//, "") || "nexgym";
  const serverUrl = `${parsed.protocol}//${parsed.username}:${parsed.password}@${parsed.host}${parsed.search}`;

  console.log(`Connecting to MySQL at ${parsed.host}...`);
  const conn = await mysql.createConnection({
    uri: serverUrl,
    allowPublicKeyRetrieval: shouldAllowPublicKeyRetrieval(dbUrl),
    multipleStatements: true,
  });

  await conn.query(
    `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await conn.query(`USE \`${dbName}\``);

  const migrationPath = path.resolve(
    process.cwd(),
    "mysql",
    "migrations",
    "0001_initial_schema.sql"
  );
  const sql = fs.readFileSync(migrationPath, "utf8");
  await conn.query(sql);
  console.log("Applied mysql/migrations/0001_initial_schema.sql.");

  for (const plan of DEMO_SAAS_PLANS) {
    await conn.execute(
      `INSERT INTO saas_plans (id, slug, name, price_inr, billing_cycle, member_limit, branch_limit, features, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), price_inr = VALUES(price_inr)`,
      [
        plan.id,
        plan.slug,
        plan.name,
        plan.price_inr,
        plan.billing_cycle,
        plan.member_limit,
        plan.branch_limit,
        JSON.stringify(plan.features),
        1,
      ]
    );
  }

  await conn.execute(
    `INSERT INTO organizations (id, name, slug, gstin, phone, email, address, city, state, brand_color, receipt_prefix, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE name = VALUES(name), gstin = VALUES(gstin)`,
    [
      DEMO_ORGANIZATION.id,
      DEMO_ORGANIZATION.name,
      DEMO_ORGANIZATION.slug,
      DEMO_ORGANIZATION.gstin,
      DEMO_ORGANIZATION.phone,
      DEMO_ORGANIZATION.email,
      DEMO_ORGANIZATION.address,
      DEMO_ORGANIZATION.city,
      DEMO_ORGANIZATION.state,
      DEMO_ORGANIZATION.brand_color,
      DEMO_ORGANIZATION.receipt_prefix,
      DEMO_ORGANIZATION.status,
    ]
  );

  await conn.execute(
    `INSERT INTO org_subscriptions (id, org_id, saas_plan_id, status, current_period_start, current_period_end, member_count_cache, message_count_cache)
     VALUES ('org-sub-1', ?, 'saas-pro', 'active', NOW(), DATE_ADD(NOW(), INTERVAL 30 DAY), 250, 1420)
     ON DUPLICATE KEY UPDATE saas_plan_id = VALUES(saas_plan_id)`,
    [DEMO_ORGANIZATION.id]
  );

  for (const branch of DEMO_BRANCHES) {
    await conn.execute(
      `INSERT INTO branches (id, org_id, name, code, address, city, phone, receipt_prefix, next_receipt_seq, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE name = VALUES(name), address = VALUES(address)`,
      [
        branch.id,
        branch.org_id,
        branch.name,
        branch.code,
        branch.address,
        branch.city,
        branch.phone,
        branch.receipt_prefix,
        branch.next_receipt_seq,
      ]
    );
  }

  const passwordHash = await bcrypt.hash("password123", 10);
  for (const role of Object.keys(DEMO_USERS_BY_ROLE) as UserRole[]) {
    const u = DEMO_USERS_BY_ROLE[role];
    await conn.execute(
      `INSERT INTO profiles (id, full_name, phone, email, password_hash, is_super_admin)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE full_name = VALUES(full_name), password_hash = VALUES(password_hash)`,
      [u.userId, u.fullName, u.phone, u.email, passwordHash, role === "super_admin" ? 1 : 0]
    );
    await conn.execute(
      `INSERT INTO memberships (id, user_id, org_id, branch_id, role, is_active)
       VALUES (?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE role = VALUES(role), is_active = 1`,
      [
        `mem-${role}-1`,
        u.userId,
        DEMO_ORGANIZATION.id,
        role === "owner" || role === "super_admin" ? null : DEMO_BRANCHES[0].id,
        role,
      ]
    );
  }

  const defaultPlans = [
    { id: "plan-monthly", name: "Monthly", duration_days: 30, price_inr: 2200, gst_percent: 18, includes_pt: 0, pt_sessions_count: 0 },
    { id: "plan-quarterly", name: "Quarterly", duration_days: 90, price_inr: 6000, gst_percent: 18, includes_pt: 0, pt_sessions_count: 0 },
    { id: "plan-halfyearly", name: "Half-Yearly", duration_days: 180, price_inr: 10500, gst_percent: 18, includes_pt: 0, pt_sessions_count: 0 },
    { id: "plan-annual", name: "Annual", duration_days: 365, price_inr: 18000, gst_percent: 18, includes_pt: 0, pt_sessions_count: 0 },
    { id: "plan-monthly-pt", name: "Monthly + PT", duration_days: 30, price_inr: 7500, gst_percent: 18, includes_pt: 1, pt_sessions_count: 12 },
    { id: "plan-couple", name: "Couple Plan (Annual)", duration_days: 365, price_inr: 32000, gst_percent: 18, includes_pt: 0, pt_sessions_count: 0 },
  ];

  for (const branch of DEMO_BRANCHES) {
    for (const p of defaultPlans) {
      await conn.execute(
        `INSERT INTO membership_plans (id, org_id, branch_id, name, duration_days, price_inr, gst_percent, includes_pt, pt_sessions_count, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE name = VALUES(name), price_inr = VALUES(price_inr)`,
        [
          `${p.id}-${branch.code.toLowerCase()}`,
          DEMO_ORGANIZATION.id,
          branch.id,
          p.name,
          p.duration_days,
          p.price_inr,
          p.gst_percent,
          p.includes_pt,
          p.pt_sessions_count,
        ]
      );
    }
  }

  console.log("MySQL db:setup complete.");
  await conn.end();
}

main().catch((err) => {
  console.error("db:setup failed:", err);
  process.exit(1);
});
