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

const defaultOrigins = ["http://localhost:5173", "http://127.0.0.1:5173"];
const envOrigins = [
  ...(process.env.CORS_ORIGIN?.split(",") ?? []),
  process.env.APP_URL ?? "",
  process.env.NEXT_PUBLIC_APP_URL ?? "",
]
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);
const allowedOrigins = Array.from(new Set([...defaultOrigins, ...envOrigins]));

app.set("trust proxy", 1);

const uploadsDir = path.resolve(process.cwd(), "uploads", "members");
fs.mkdirSync(uploadsDir, { recursive: true });

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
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

const webDir = process.env.CLIENT_DIST_DIR
  ? path.resolve(process.env.CLIENT_DIST_DIR)
  : path.resolve(process.cwd(), "..", "web");

if (fs.existsSync(path.join(webDir, "index.html"))) {
  app.use(
    express.static(webDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith("index.html")) {
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
          res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        }
      },
    })
  );

  app.get("*", (req, res, next) => {
    if (
      req.path === "/api" ||
      req.path.startsWith("/api/") ||
      req.path === "/uploads" ||
      req.path.startsWith("/uploads/")
    ) {
      next();
      return;
    }
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.sendFile(path.join(webDir, "index.html"));
  });
}

app.listen(PORT, () => {
  console.log(`NexGym API running on http://localhost:${PORT}`);
});
