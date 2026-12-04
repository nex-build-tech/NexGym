import "dotenv/config";
import path from "node:path";
import fs from "node:fs";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import type { RowDataPacket } from "mysql2/promise";
import { query } from "./db/mysql.js";
import { runFullSeed } from "./db/seed.js";
import authRoutes from "./routes/auth.js";
import memberRoutes from "./routes/members.js";
import planRoutes from "./routes/plans.js";
import dashboardRoutes from "./routes/dashboard.js";
import receiptRoutes from "./routes/receipts.js";
import calendarRoutes from "./routes/calendar.js";
import leadRoutes from "./routes/leads.js";
import expenseRoutes from "./routes/expenses.js";
import ptRoutes from "./routes/pt.js";
import settingsRoutes from "./routes/settings.js";

const app = express();
const PORT = Number(process.env.API_PORT || 4000);

const uploadsDir = path.resolve(process.cwd(), "uploads", "members");
fs.mkdirSync(uploadsDir, { recursive: true });

app.use(
  cors({
    origin: ["http://localhost:5173", "http://127.0.0.1:5173"],
    credentials: true,
  })
);
app.use(express.json({ limit: "10mb" }));
app.use(cookieParser());
app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads")));

app.get("/api/health", async (_req, res) => {
  try {
    await query<RowDataPacket[]>("SELECT 1 AS ok");
    res.json({ ok: true, db: "mysql" });
  } catch (err) {
    res.status(503).json({
      ok: false,
      error: err instanceof Error ? err.message : "MySQL unreachable",
    });
  }
});

app.post("/api/seed/reset", async (_req, res) => {
  try {
    await runFullSeed();
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Reset failed" });
  }
});

app.use("/api/auth", authRoutes);
app.use("/api/members", memberRoutes);
app.use("/api/plans", planRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/receipts", receiptRoutes);
app.use("/api/calendar", calendarRoutes);
app.use("/api/leads", leadRoutes);
app.use("/api/expenses", expenseRoutes);
app.use("/api/pt", ptRoutes);
app.use("/api/settings", settingsRoutes);

app.listen(PORT, () => {
  console.log(`NexGym API running on http://localhost:${PORT}`);
});
