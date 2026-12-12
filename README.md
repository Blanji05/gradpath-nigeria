# GradPath Nigeria — Worldwide Opportunities Directory

A multi-department opportunity platform built with **JavaScript (React + Vite)** and **Python (FastAPI + SQLite)** covering:
- **Worldwide Master's Scholarships** (UK, Germany, EU, USA, Canada, Australia, Japan, South Korea, Sweden, China, Hungary, Rwanda, Nigeria)
- **Graduate Trainee Programmes** (Nigeria & International)
- **Internships & SIWES** (Nigeria & Global Remote)
- **South West Nigeria NYSC PPA Placements** (Lagos, Ogun, Oyo, Osun, Ondo, Ekiti)
- **Email (SMTP) & Telegram Bot Alerts** + **Automatic Worldwide Feed Sync** across 7 global sources (Remotive, Arbeitnow Europe, The Muse Global, Opportunity Desk Scholarships & Fellowships RSS, Scholars4Dev Worldwide RSS, AfterSchoolAfrica RSS)

---

## Hosting Guide (Deploy Online in Minutes)

### Option 1 — Free Single-Service Hosting on Render (Recommended)
This repo includes a multi-stage `Dockerfile` and `render.yaml` so **one single web service** builds the React frontend and serves both the website (`/`) and the Python FastAPI backend (`/api/*`) together.

1. Create a GitHub repository and push this folder (`c:\Users\DELL\Documents\cs-opportunity-hub`):
   ```powershell
   cd c:\Users\DELL\Documents\cs-opportunity-hub
   git init
   git add .
   git commit -m "Initial GradPath worldwide deployment"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/gradpath-nigeria.git
   git push -u origin main
   ```
2. Go to [render.com](https://render.com) → **New +** → **Blueprint** (or **Web Service** using Docker) → select your GitHub repo.
3. Render automatically reads `render.yaml` and `Dockerfile`.
4. (Optional) Add your environment variables in Render Dashboard → **Environment**:
   - `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASSWORD` (for live Email alerts)
   - `TELEGRAM_BOT_TOKEN` (from `@BotFather` for live Telegram alerts)
   - `GEMINI_API_KEY` (optional LLM link extractor)
   - `AUTO_SYNC_HOURS=6` (automatically pulls new worldwide opportunities every 6 hours)
5. Click **Deploy** — your live URL (`https://gradpath-nigeria.onrender.com`) serves both the website and live worldwide scraper!

### Option 2 — Railway (One-Click Docker)
1. Push to GitHub.
2. Go to [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo**.
3. Railway detects `Dockerfile` & `railway.json` automatically and gives you a public HTTPS domain under **Settings → Networking → Generate Domain**.

### Option 3 — Split Hosting (Vercel Frontend + Render Backend)
- Deploy `backend/` on Render, then deploy `frontend/` on Vercel with `VITE_API_BASE_URL=https://your-render-service.onrender.com`.

---

## Local Development

### 1. Start Python FastAPI Backend
```powershell
cd c:\Users\DELL\Documents\cs-opportunity-hub\backend
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

### 2. Start JavaScript Frontend (Dev Mode)
```powershell
cd c:\Users\DELL\Documents\cs-opportunity-hub\frontend
npm.cmd run dev
```
*(Or after running `npm.cmd run build` inside `frontend/`, FastAPI also serves the full production site directly at `http://127.0.0.1:8000`!)*
