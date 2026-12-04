# NexGym — Lightsail CI/CD Setup

On every push to `main`, GitHub Actions builds the TypeScript backend (`server/`) and Vite frontend (`client/`) and deploys **only compiled build outputs (`dist`) and runtime config files** to your server (no `src/` files or dev dependencies on the server).

## Server Directory Layout

```text
~/nexgym/
├── api/                     # Deployed by deploy-backend.yml
│   ├── dist/                # Compiled Express backend
│   ├── mysql/migrations/    # SQL schema for db:setup
│   ├── node_modules/        # Production dependencies only (npm ci --omit=dev)
│   ├── uploads/members/     # Preserved across deploys
│   ├── .env                 # Server secrets & config (preserved across deploys)
│   ├── ecosystem.config.cjs # PM2 config (process name: nexgym-api)
│   ├── package.json
│   └── package-lock.json
└── web/                     # Deployed by deploy-frontend.yml (client/dist)
    ├── index.html
    ├── assets/
    └── images/
```

## 1. GitHub Repository Secrets

Add these secrets under **GitHub Repo → Settings → Secrets and variables → Actions**:

| Secret | Required | Example |
| --- | --- | --- |
| `LIGHTSAIL_HOST` | Yes | `13.200.xx.xx` or `yourdomain.com` |
| `LIGHTSAIL_USER` | Yes | `ec2-user` or `ubuntu` |
| `LIGHTSAIL_SSH_KEY` | Yes | Full contents of your Lightsail `.pem` private key |
| `LIGHTSAIL_PORT` | No | `22` (defaults to `22` if unset) |

## 2. One-Time Server Preparation

1. Ensure **Node.js 22**, **PM2** (`npm install -g pm2`), **MySQL 8+**, and **Nginx** are installed on the server.
2. Create `~/nexgym/api/.env` (or `~/nexgym/.env`) from `.env.example`:
   ```bash
   mkdir -p ~/nexgym/api
   nano ~/nexgym/api/.env
   ```
   Set at minimum:
   ```env
   DATABASE_URL=mysql://root:NextBuild@2026@127.0.0.1:3306/nexgym
   API_PORT=4000
   APP_URL=https://dazclothess.com/
   CORS_ORIGIN=https://dazclothess.com/
   AUTH_SECRET=nexgym
   ```
3. Configure Nginx using [nginx.conf.example](./nginx.conf.example) (replace `<LIGHTSAIL_USER>` and `your-domain.com`), then allow Nginx to traverse your home directory if needed:
   ```bash
   chmod o+x "$HOME"
   sudo nginx -t && sudo systemctl reload nginx
   ```
   *(Note: `server/dist/index.js` also falls back to serving `../web` directly if Nginx proxies all routes to port `4000`.)*
4. Enable PM2 startup on reboot (once after the first deploy):
   ```bash
   pm2 startup
   ```
5. To initialize/seed the MySQL schema on the server after the first deploy:
   ```bash
   cd ~/nexgym/api
   npm run db:setup
   ```
