# GradPath Nigeria — Worldwide Opportunities Directory

A multi-department opportunity platform built with **JavaScript (React + Vite)** and **Python (FastAPI + SQLite)** covering:
- **Worldwide Master's Scholarships** (UK, Germany, EU, USA, Canada, Australia, Japan, South Korea, Sweden, China, Hungary, Rwanda, Nigeria)
- **Graduate Trainee Programmes** (Nigeria & International)
- **Internships & SIWES** (Nigeria & Global Remote)
- **South West Nigeria NYSC PPA Placements** (Lagos, Ogun, Oyo, Osun, Ondo, Ekiti)
- **Direct Application Links & Step-by-Step Instructions** (Website apply vs. Email/Message contact vs. PPA Letter vs. Portal + Embassy/FSB)
- **Email (SMTP) & Telegram Bot Alerts** + **Worldwide Feed Sync** across 7 global sources

---

## Hosting Guide

### Option 1 — Deploy Full-Stack on Vercel (Fastest & Free — Recommended)
This repository uses **Vercel Services** in `vercel.json` so **Vercel hosts both `frontend/` (Vite React) and `backend/` (Python FastAPI `/api/*`) together** in one deployment.

1. Push your project to GitHub:
   ```powershell
   cd c:\Users\DELL\Documents\cs-opportunity-hub
   git push -u origin main
   ```
2. Sign in to [vercel.com](https://vercel.com) → **Add New...** → **Project**.
3. Import your `gradpath-nigeria` GitHub repository (**leave Root Directory as `./` and Application Preset as `Services`**).
4. *(Optional)* Under **Environment Variables**, add:
   - `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASSWORD` (for live Email alerts)
   - `TELEGRAM_BOT_TOKEN` (from `@BotFather` for live Telegram alerts)
   - `GEMINI_API_KEY` (optional LLM link extractor)
5. Click **Deploy** — Vercel gives you a live `https://your-project.vercel.app` URL immediately!

### Option 2 — Render / Railway (Docker Single-Service)
- Push to GitHub and deploy using `Dockerfile` + `render.yaml` (Render) or `railway.json` (Railway).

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
*(Or open `http://127.0.0.1:8000` directly to preview the compiled production build served by FastAPI.)*
