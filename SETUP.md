# NexGym — Setup Guide

## Prerequisites

- **Node.js** 20+ (with `npm`)
- **MySQL** 8.0+ (or MariaDB compatible with `mysql2`, running locally or remotely)
- *(Optional)* **Flutter SDK** if you also plan to run `mobile_app/`

---

## 1. Extract & Configure Environment

1. Extract `nexGym-setup.zip` into a folder (e.g. `nexGym/`).
2. Open a terminal in the extracted project root (`nexGym/`).
3. Copy `.env.example` to `.env`:
   - **Windows (PowerShell):**
     ```powershell
     Copy-Item .env.example .env
     ```
   - **macOS / Linux:**
     ```bash
     cp .env.example .env
     ```
4. Edit `.env` and set your MySQL connection string and secret:
   ```env
   DATABASE_URL=mysql://root:@localhost:3307/nexgym
   AUTH_SECRET=change-me-in-production
   ```
   *(Update `root`, password, host, and port `3307`/`3306` to match your MySQL server.)*

---

## 2. Install Dependencies

Install packages for the root workspace, backend (`server/`), and frontend (`client/`):

```bash
npm install
npm --prefix server install
npm --prefix client install
```

---

## 3. Setup & Seed Database

Make sure your MySQL server is running, then run:

```bash
npm run db:setup
npm run db:seed
```

- `db:setup` creates the `nexgym` database (if missing), applies `mysql/migrations/0001_initial_schema.sql`, and inserts base SaaS plans, organization, branches, and demo users.
- `db:seed` populates demo members, plans, receipts, leads, expenses, PT sessions, and reminder rules.

---

## 4. Run the Application (Development)

Start both the Express API (`http://localhost:4000`) and Vite React frontend (`http://localhost:5173`):

```bash
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## 5. Production Build

To type-check and build both `server` and `client`:

```bash
npm run build
```

Then start the compiled API server:

```bash
npm --prefix server run start
```
*(Serve `client/dist` via your web server / reverse proxy and forward `/api` and `/uploads` to `http://localhost:4000`.)*
