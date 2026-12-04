import "dotenv/config";
import { randomUUID } from "node:crypto";
import { addDays, format, subDays, subMonths } from "date-fns";
import { execute, getPool } from "./mysql.js";
import {
  DEMO_BRANCH_CHEMBUR_ID,
  DEMO_BRANCH_KURLA_ID,
  DEMO_ORG_ID,
} from "./seed-constants.js";

const FIRST_NAMES = [
  "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Sai", "Reyansh", "Ayaan",
  "Krishna", "Ishaan", "Rohan", "Siddharth", "Karan", "Pranav", "Omkar", "Nikhil",
  "Ananya", "Diya", "Pari", "Aadhya", "Kavya", "Riya", "Sneha", "Pooja",
  "Neha", "Shruti", "Tanvi", "Meera", "Priya", "Nandini", "Aishwarya", "Simran",
];

const LAST_NAMES = [
  "Sharma", "Patel", "Deshmukh", "Kulkarni", "Sawant", "Joshi", "Nair", "Mehta",
  "Shah", "Verma", "Rathod", "Parab", "More", "Kamble", "Jadhav", "Pawar",
  "Gupta", "Singh", "Iyer", "Menon", "Bhat", "Shetty", "Chavan", "Shinde",
];

const GOALS = [
  "Fat loss & conditioning",
  "Muscle hypertrophy",
  "Strength & powerlifting",
  "Marathon stamina",
  "General fitness & mobility",
  "Core & posture",
];

const LEAD_SOURCES = ["walk_in", "instagram", "google", "referral", "flyer"] as const;
const LEAD_STAGES = ["new", "trial", "followup", "joined", "lost"] as const;
const PAYMENT_MODES = ["upi", "cash", "card", "bank_transfer"] as const;

function pick<T>(arr: readonly T[], idx: number): T {
  return arr[idx % arr.length];
}

export async function runFullSeed() {
  const pool = getPool();
  const conn = await pool.getConnection();

  try {
    console.log("Cleaning previous demo operational rows...");
    await conn.query("SET FOREIGN_KEY_CHECKS = 0");
    for (const tbl of [
      "audit_log", "tasks", "message_log", "reminders_rules", "message_templates",
      "expenses", "expense_categories", "commission_payouts", "commission_rules",
      "pt_sessions", "pt_enrollments", "pt_packages", "trainers",
      "trials", "lead_activities", "leads", "receipts", "payments",
      "member_subscriptions", "members",
    ]) {
      await conn.execute(`DELETE FROM ${tbl} WHERE org_id = ?`, [DEMO_ORG_ID]);
    }
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");

    // 1. Trainers (3 trainers)
    const trainers = [
      { id: "trainer-1", branch: DEMO_BRANCH_KURLA_ID, userId: "user-trainer-1", name: "Vikram Rathod", phone: "9820444556", spec: "Strength & Hypertrophy", type: "percentage", val: 40 },
      { id: "trainer-2", branch: DEMO_BRANCH_KURLA_ID, userId: null, name: "Rohan Parab", phone: "9820455667", spec: "Fat Loss & HIIT", type: "fixed_per_session", val: 450 },
      { id: "trainer-3", branch: DEMO_BRANCH_CHEMBUR_ID, userId: null, name: "Neha Sawant", phone: "9820466778", spec: "Mobility & Functional", type: "percentage", val: 45 },
    ];
    for (const t of trainers) {
      await conn.execute(
        `INSERT INTO trainers (id, org_id, branch_id, user_id, full_name, phone, specialization, commission_type, commission_value, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [t.id, DEMO_ORG_ID, t.branch, t.userId, t.name, t.phone, t.spec, t.type, t.val]
      );
    }

    // 2. PT Packages
    const ptPackages = [
      { id: "pt-pkg-12", branch: DEMO_BRANCH_KURLA_ID, name: "12 Sessions Transformation", sessions: 12, days: 30, fee: 6500 },
      { id: "pt-pkg-24", branch: DEMO_BRANCH_KURLA_ID, name: "24 Sessions Pro Coaching", sessions: 24, days: 60, fee: 12000 },
      { id: "pt-pkg-12-chm", branch: DEMO_BRANCH_CHEMBUR_ID, name: "12 Sessions Functional PT", sessions: 12, days: 30, fee: 6000 },
    ];
    for (const p of ptPackages) {
      await conn.execute(
        `INSERT INTO pt_packages (id, org_id, branch_id, name, sessions_count, validity_days, fee_inr, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
        [p.id, DEMO_ORG_ID, p.branch, p.name, p.sessions, p.days, p.fee]
      );
    }

    // 3. 250 Members + Subscriptions + 6 months Payments & Receipts
    const today = new Date();
    const plansKurla = [
      { id: "plan-monthly-krl", name: "Monthly", days: 30, price: 2200 },
      { id: "plan-quarterly-krl", name: "Quarterly", days: 90, price: 6000 },
      { id: "plan-halfyearly-krl", name: "Half-Yearly", days: 180, price: 10500 },
      { id: "plan-annual-krl", name: "Annual", days: 365, price: 18000 },
      { id: "plan-monthly-pt-krl", name: "Monthly + PT", days: 30, price: 7500 },
      { id: "plan-couple-krl", name: "Couple Plan (Annual)", days: 365, price: 32000 },
    ];
    const plansChembur = [
      { id: "plan-monthly-chm", name: "Monthly", days: 30, price: 2200 },
      { id: "plan-quarterly-chm", name: "Quarterly", days: 90, price: 6000 },
      { id: "plan-annual-chm", name: "Annual", days: 365, price: 18000 },
    ];

    let receiptSeq = 1;
    for (let i = 0; i < 250; i++) {
      const isChembur = i >= 190;
      const branchId = isChembur ? DEMO_BRANCH_CHEMBUR_ID : DEMO_BRANCH_KURLA_ID;
      const plan = isChembur ? pick(plansChembur, i) : pick(plansKurla, i);
      const memberId = randomUUID();
      const fullName = `${pick(FIRST_NAMES, i)} ${pick(LAST_NAMES, i * 3 + 1)}`;
      const phone = `98204${String(10000 + i).padStart(5, "0")}`;
      const code = `PHF-${String(1001 + i)}`;

      // Status distribution: 180 active, 22 expiring, 33 expired, 15 frozen
      let status: "active" | "expiring" | "expired" | "frozen" = "active";
      let endDate: Date;
      let startDate: Date;

      if (i < 180) {
        status = "active";
        startDate = subDays(today, (i % 45) + 5);
        endDate = addDays(startDate, plan.days);
        if (endDate <= addDays(today, 7)) endDate = addDays(today, 15 + (i % 60));
      } else if (i < 202) {
        status = "expiring";
        endDate = addDays(today, (i % 6) + 1);
        startDate = subDays(endDate, plan.days);
      } else if (i < 235) {
        status = "expired";
        endDate = subDays(today, (i % 25) + 2);
        startDate = subDays(endDate, plan.days);
      } else {
        status = "frozen";
        startDate = subDays(today, 20);
        endDate = addDays(today, 45);
      }

      const dob = format(subMonths(today, 240 + (i % 180)), "yyyy-MM-dd");

      await conn.execute(
        `INSERT INTO members (id, org_id, branch_id, member_code, full_name, phone, gender, dob, goals, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          memberId,
          DEMO_ORG_ID,
          branchId,
          code,
          fullName,
          phone,
          i % 3 === 0 ? "female" : "male",
          dob,
          pick(GOALS, i),
          status,
        ]
      );

      const subId = randomUUID();
      const gst = Number((plan.price * 0.18).toFixed(2));
      const net = plan.price + gst;
      const hasDue = i % 11 === 0 ? 1500 : 0;
      const paid = Math.max(0, net - hasDue);

      await conn.execute(
        `INSERT INTO member_subscriptions (
          id, org_id, branch_id, member_id, plan_id, start_date, end_date, status,
          frozen_days, total_fee, discount_amount, gst_amount, net_payable, amount_paid, balance_due
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
        [
          subId,
          DEMO_ORG_ID,
          branchId,
          memberId,
          plan.id,
          format(startDate, "yyyy-MM-dd"),
          format(endDate, "yyyy-MM-dd"),
          status,
          status === "frozen" ? 15 : 0,
          plan.price,
          gst,
          net,
          paid,
          hasDue,
        ]
      );

      // Spread payments across the last 6 months for realistic charts
      const monthsAgo = i % 6;
      const paidAt = subDays(subMonths(today, monthsAgo), i % 20);
      const payId = randomUUID();
      const cgst = Number((gst / 2).toFixed(2));

      await conn.execute(
        `INSERT INTO payments (id, org_id, branch_id, member_id, subscription_id, amount, gst_amount, cgst_amount, sgst_amount, payment_mode, reference_no, paid_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          payId,
          DEMO_ORG_ID,
          branchId,
          memberId,
          subId,
          paid,
          gst,
          cgst,
          cgst,
          pick(PAYMENT_MODES, i),
          `TXN${2026000 + i}`,
          format(paidAt, "yyyy-MM-dd HH:mm:ss"),
        ]
      );

      const recNum = `PHF-2026-${String(receiptSeq++).padStart(4, "0")}`;
      await conn.execute(
        `INSERT INTO receipts (id, org_id, branch_id, payment_id, member_id, receipt_number, issued_at, payload)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          randomUUID(),
          DEMO_ORG_ID,
          branchId,
          payId,
          memberId,
          recNum,
          format(paidAt, "yyyy-MM-dd HH:mm:ss"),
          JSON.stringify({
            gymName: "PowerHouse Fitness",
            memberName: fullName,
            planName: plan.name,
            totalAmount: paid,
          }),
        ]
      );

      // Add PT Enrollments & PT Sessions (Kurla + Chembur)
      if (i < 16 || (i >= 190 && i < 196)) {
        const isChm = i >= 190;
        const trainer = isChm ? trainers[2] : trainers[i % 2];
        const enrBranch = isChm ? DEMO_BRANCH_CHEMBUR_ID : DEMO_BRANCH_KURLA_ID;
        const pkgId = isChm ? "pt-pkg-12-chm" : "pt-pkg-12";
        const enrId = randomUUID();
        const used = (i % 6) + 2;

        await conn.execute(
          `INSERT INTO pt_enrollments (id, org_id, branch_id, member_id, trainer_id, package_id, sessions_total, sessions_used, fee_paid, start_date, end_date, status)
           VALUES (?, ?, ?, ?, ?, ?, 12, ?, ?, ?, ?, 'active')`,
          [
            enrId,
            DEMO_ORG_ID,
            enrBranch,
            memberId,
            trainer.id,
            pkgId,
            used,
            isChm ? 6000 : 6500,
            format(subDays(today, 20), "yyyy-MM-dd"),
            format(addDays(today, 15), "yyyy-MM-dd"),
          ]
        );

        // Seed completed PT session logs across recent months for each enrollment
        for (let s = 0; s < Math.min(used, 4); s++) {
          const sessDate = subDays(subMonths(today, s % 4), (i + s) % 12);
          await conn.execute(
            `INSERT INTO pt_sessions (id, org_id, branch_id, enrollment_id, trainer_id, member_id, scheduled_at, completed_at, status, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?)`,
            [
              randomUUID(),
              DEMO_ORG_ID,
              enrBranch,
              enrId,
              trainer.id,
              memberId,
              format(sessDate, "yyyy-MM-dd 08:00:00"),
              format(sessDate, "yyyy-MM-dd 09:00:00"),
              s % 2 === 0 ? "Upper body hypertrophy & progressive overload" : "Core conditioning & mobility drills",
            ]
          );
        }
      }
    }

    // 4. Expense Categories & 6 Months of Expenses (Both Branches)
    const cats = ["Rent", "Salaries", "Electricity", "Repairs", "Marketing", "Misc"];
    for (const bId of [DEMO_BRANCH_KURLA_ID, DEMO_BRANCH_CHEMBUR_ID]) {
      const catIds: Record<string, string> = {};
      const prefix = bId === DEMO_BRANCH_KURLA_ID ? "krl" : "chm";
      for (const c of cats) {
        const cid = `cat-${prefix}-${c.toLowerCase()}`;
        catIds[c] = cid;
        await conn.execute(
          `INSERT INTO expense_categories (id, org_id, branch_id, name, is_default) VALUES (?, ?, ?, ?, 1)`,
          [cid, DEMO_ORG_ID, bId, c]
        );
      }

      const monthlyExpenses = bId === DEMO_BRANCH_KURLA_ID
        ? [
            { cat: "Rent", title: "Kurla Studio Monthly Rent", amount: 85000, recurring: 1 },
            { cat: "Salaries", title: "Trainers & Front Desk Payroll", amount: 95000, recurring: 1 },
            { cat: "Electricity", title: "Adani Electricity Bill", amount: 24500, recurring: 1 },
            { cat: "Marketing", title: "Instagram & Google Local Ads", amount: 12000, recurring: 0 },
            { cat: "Repairs", title: "Treadmill Belt & AC Servicing", amount: 7500, recurring: 0 },
          ]
        : [
            { cat: "Rent", title: "Chembur Studio Monthly Rent", amount: 65000, recurring: 1 },
            { cat: "Salaries", title: "Chembur Branch Payroll", amount: 58000, recurring: 1 },
            { cat: "Electricity", title: "MSEDCL Power Bill", amount: 18500, recurring: 1 },
            { cat: "Marketing", title: "Local Flyers & Meta Ads", amount: 8000, recurring: 0 },
          ];

      for (let m = 0; m < 6; m++) {
        for (const exp of monthlyExpenses) {
          const expDate = format(subMonths(today, m), "yyyy-MM-05");
          await conn.execute(
            `INSERT INTO expenses (id, org_id, branch_id, category_id, title, amount, expense_date, paid_via, is_recurring, recurring_interval)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'bank_transfer', ?, ?)`,
            [
              randomUUID(),
              DEMO_ORG_ID,
              bId,
              catIds[exp.cat],
              exp.title,
              exp.amount,
              expDate,
              exp.recurring,
              exp.recurring ? "monthly" : null,
            ]
          );
        }
      }
    }

    // 5. 60 Leads across stages + active trials
    for (let i = 0; i < 60; i++) {
      const leadId = randomUUID();
      const stage = pick(LEAD_STAGES, i);
      const branchId = i < 48 ? DEMO_BRANCH_KURLA_ID : DEMO_BRANCH_CHEMBUR_ID;
      await conn.execute(
        `INSERT INTO leads (id, org_id, branch_id, full_name, phone, source, interest, stage, next_followup_at, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          leadId,
          DEMO_ORG_ID,
          branchId,
          `${pick(FIRST_NAMES, i + 5)} ${pick(LAST_NAMES, i + 7)}`,
          `98190${String(20000 + i).padStart(5, "0")}`,
          pick(LEAD_SOURCES, i),
          pick(GOALS, i),
          stage,
          format(addDays(today, (i % 5) - 1), "yyyy-MM-dd"),
          "Interested in morning 7 AM batch",
        ]
      );

      if (stage === "trial") {
        await conn.execute(
          `INSERT INTO trials (id, org_id, branch_id, lead_id, duration_days, start_date, end_date, status, sessions_attended)
           VALUES (?, ?, ?, ?, 3, ?, ?, 'active', 1)`,
          [
            randomUUID(),
            DEMO_ORG_ID,
            branchId,
            leadId,
            format(subDays(today, 1), "yyyy-MM-dd"),
            format(addDays(today, 2), "yyyy-MM-dd"),
          ]
        );
      }
    }

    // 6. Reminder Rules, Tasks, Message Log & Commission Payouts (Both Branches)
    const rules = [
      { key: "expiry_minus_7", title: "7 Days Before Expiry", offset: -7, createTask: 0 },
      { key: "expiry_day", title: "On Expiry Day", offset: 0, createTask: 0 },
      { key: "expiry_plus_3", title: "3 Days After Expiry (Call Task)", offset: 3, createTask: 1 },
      { key: "trial_last_day", title: "Trial Last Day", offset: 0, createTask: 0 },
      { key: "dues_every_3_days", title: "Pending Dues Reminder", offset: 3, createTask: 0 },
      { key: "birthday_wishes", title: "Member Birthday Wishes", offset: 0, createTask: 0 },
    ];
    for (const bId of [DEMO_BRANCH_KURLA_ID, DEMO_BRANCH_CHEMBUR_ID]) {
      for (const r of rules) {
        await conn.execute(
          `INSERT INTO reminders_rules (id, org_id, branch_id, rule_key, title, trigger_offset_days, is_enabled, create_task)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
          [randomUUID(), DEMO_ORG_ID, bId, r.key, r.title, r.offset, r.createTask]
        );
      }

      const sampleTasks = [
        { title: "Follow up on 7-day expiring renewals", type: "renewal", offset: 0 },
        { title: "Call trial pass leads for conversion", type: "followup", offset: 1 },
        { title: "Verify pending UPI balance dues", type: "dues", offset: 2 },
      ];
      for (const t of sampleTasks) {
        await conn.execute(
          `INSERT INTO tasks (id, org_id, branch_id, title, task_type, due_date, status)
           VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
          [randomUUID(), DEMO_ORG_ID, bId, t.title, t.type, format(addDays(today, t.offset), "yyyy-MM-dd")]
        );
      }

      await conn.execute(
        `INSERT INTO message_log (id, org_id, branch_id, channel, recipient_phone, template_name, body, status, sent_at)
         VALUES (?, ?, ?, 'whatsapp', '+91 98204 10005', 'Renewal Reminder', 'Hi! Your PowerHouse Fitness membership expires in 5 days. Renew today to keep your streak!', 'sent', NOW())`,
        [randomUUID(), DEMO_ORG_ID, bId]
      );
    }

    for (let m = 0; m < 3; m++) {
      const mKey = format(subMonths(today, m), "yyyy-MM");
      for (const tr of trainers) {
        const sessCount = tr.id === "trainer-1" ? 28 - m * 3 : 20 - m * 2;
        const gross = sessCount * 550;
        const comm = tr.type === "percentage" ? Math.round(gross * (tr.val / 100)) : sessCount * tr.val;
        await conn.execute(
          `INSERT INTO commission_payouts (id, org_id, branch_id, trainer_id, month_key, total_sessions, gross_pt_fee, commission_amount, status, paid_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            randomUUID(),
            DEMO_ORG_ID,
            tr.branch,
            tr.id,
            mKey,
            sessCount,
            gross,
            comm,
            m === 0 ? "pending" : "paid",
            m === 0 ? null : format(subMonths(today, m), "yyyy-MM-28 18:00:00"),
          ]
        );
      }
    }

    console.log("Seeded 250 members, 3 trainers, 6 months payments & expenses, 60 leads.");
  } finally {
    conn.release();
  }
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, "/")}` || process.argv[1]?.endsWith("seed.ts")) {
  runFullSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Seed failed:", err);
      process.exit(1);
    });
}
