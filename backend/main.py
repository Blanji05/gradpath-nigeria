from __future__ import annotations

import asyncio
import contextlib
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from aggregator import LIVE_FEEDS, sync_live_opportunities
from alerts import (
    is_smtp_configured,
    is_telegram_configured,
    send_email_alert,
    send_telegram_alert,
)
from database import (
    ensure_db_ready,
    get_alert_settings,
    get_opportunity_by_id,
    get_student_profile,
    init_db,
    list_alert_logs,
    list_opportunities,
    save_alert_log,
    save_alert_settings,
    save_opportunity,
    save_student_profile,
    update_tracker_status,
)
from intelligence import (
    evaluate_match,
    extract_with_gemini,
    extract_with_python_nlp,
    fetch_url_content,
    matches_department,
)
from models import (
    AlertDispatchResponse,
    AlertLog,
    AlertSettings,
    AlertTestRequest,
    AnalyzeRequest,
    AnalyzeResponse,
    DEPARTMENTS,
    OpportunityRecord,
    SOUTH_WEST_STATES,
    StudentProfile,
    SyncResponse,
    TrackerUpdateRequest,
)

load_dotenv()

LAST_SYNC_AT: str | None = None


async def _background_worldwide_sync_loop(interval_hours: float) -> None:
    global LAST_SYNC_AT
    # Wait briefly on boot so server starts immediately, then sync worldwide feeds periodically
    await asyncio.sleep(20)
    while True:
        try:
            await sync_live_opportunities()
            LAST_SYNC_AT = datetime.now(timezone.utc).isoformat()
        except Exception:
            pass
        await asyncio.sleep(max(1800, int(interval_hours * 3600)))


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_db_ready()
    auto_sync_hours = float(os.getenv("AUTO_SYNC_HOURS", "6").strip() or "0")
    sync_task: asyncio.Task[None] | None = None
    is_serverless = bool(os.getenv("VERCEL")) or os.getenv("DISABLE_AUTO_SYNC", "").lower() == "true"
    if auto_sync_hours > 0 and not is_serverless:
        sync_task = asyncio.create_task(_background_worldwide_sync_loop(auto_sync_hours))
    try:
        yield
    finally:
        if sync_task is not None:
            sync_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await sync_task


app = FastAPI(
    title="GradPath — Worldwide Scholarships, Graduate Trainees, Internships & NYSC PPA API",
    description="Multi-department worldwide opportunity finder for Nigerian students and graduates inside and outside Nigeria.",
    version="2.1.0",
    lifespan=lifespan,
)


@app.middleware("http")
async def _ensure_db_middleware(request: Request, call_next):
    if request.url.path.startswith("/api/"):
        ensure_db_ready()
    return await call_next(request)

allowed_origins = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins if "*" not in allowed_origins else ["*"],
    allow_credentials="*" not in allowed_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _enrich_with_profile(records: list[OpportunityRecord], profile: StudentProfile) -> list[OpportunityRecord]:
    enriched: list[OpportunityRecord] = []
    for rec in records:
        score, checks = evaluate_match(rec, profile)
        rec.match_score = score
        rec.eligibility_checks = checks
        enriched.append(rec)
    return enriched


@app.get("/api/health")
async def health() -> dict[str, object]:
    settings = get_alert_settings()
    return {
        "status": "ok",
        "backend": "python-fastapi",
        "gemini_enabled": bool(os.getenv("GEMINI_API_KEY", "").strip()),
        "smtp_configured": is_smtp_configured(),
        "telegram_configured": is_telegram_configured(settings),
        "worldwide_sources_count": len(LIVE_FEEDS),
        "last_sync_at": LAST_SYNC_AT,
    }


@app.get("/api/meta")
async def get_meta() -> dict[str, object]:
    return {
        "departments": DEPARTMENTS,
        "south_west_states": SOUTH_WEST_STATES,
        "worldwide_sources": [label for label, _ in LIVE_FEEDS],
    }


@app.get("/api/profile", response_model=StudentProfile)
async def read_profile() -> StudentProfile:
    return get_student_profile()


@app.put("/api/profile", response_model=StudentProfile)
async def update_profile(profile: StudentProfile) -> StudentProfile:
    return save_student_profile(profile)


@app.get("/api/opportunities", response_model=list[OpportunityRecord])
async def get_opportunities(
    q: str = Query(default=""),
    category: str = Query(default="all"),
    department: str = Query(default="all"),
    region: str = Query(default="all"),
    sw_state: str = Query(default="all"),
    tracker: str = Query(default="all"),
    hide_expired: bool = Query(default=False),
    sort: str = Query(default="match"),
) -> list[OpportunityRecord]:
    profile = get_student_profile()
    effective_profile = (
        profile.model_copy(update={"department": department})
        if department and department not in ("all", "All Departments")
        else profile
    )
    records = _enrich_with_profile(list_opportunities(), effective_profile)

    if category != "all":
        records = [r for r in records if r.category == category]
    if department and department not in ("all", "All Departments"):
        records = [r for r in records if matches_department(r.departments, department)]
    if region != "all":
        records = [r for r in records if r.region_scope == region]
    if sw_state and sw_state != "all":
        records = [r for r in records if (r.nigeria_state or "").lower() == sw_state.lower()]
    if tracker == "tracked":
        records = [r for r in records if r.tracker_status != "none"]
    elif tracker != "all":
        records = [r for r in records if r.tracker_status == tracker]
    if hide_expired:
        records = [r for r in records if not r.is_expired]

    if q.strip():
        terms = [t for t in q.lower().split() if len(t) > 1]
        filtered: list[OpportunityRecord] = []
        for rec in records:
            haystack = " ".join(
                [
                    rec.title,
                    rec.organization,
                    rec.country,
                    rec.location,
                    rec.nigeria_state or "",
                    rec.funding_type,
                    rec.summary,
                    " ".join(rec.departments),
                    " ".join(rec.cs_subfields),
                    " ".join(rec.requirements),
                ]
            ).lower()
            if all(term in haystack for term in terms):
                filtered.append(rec)
        records = filtered

    if sort == "deadline":
        records.sort(key=lambda r: (r.is_expired, r.deadline or "9999-12-31"))
    elif sort == "newest":
        records.sort(key=lambda r: r.created_at, reverse=True)
    else:
        records.sort(key=lambda r: (not r.is_expired, r.match_score or 0), reverse=True)

    return records


@app.get("/api/opportunities/{opp_id}", response_model=OpportunityRecord)
async def get_opportunity(opp_id: str) -> OpportunityRecord:
    rec = get_opportunity_by_id(opp_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Opportunity not found")
    profile = get_student_profile()
    score, checks = evaluate_match(rec, profile)
    rec.match_score = score
    rec.eligibility_checks = checks
    return rec


@app.patch("/api/opportunities/{opp_id}/tracker", response_model=OpportunityRecord)
async def set_tracker(opp_id: str, payload: TrackerUpdateRequest) -> OpportunityRecord:
    updated = update_tracker_status(opp_id, payload.tracker_status)
    if not updated:
        raise HTTPException(status_code=404, detail="Opportunity not found")
    profile = get_student_profile()
    score, checks = evaluate_match(updated, profile)
    updated.match_score = score
    updated.eligibility_checks = checks
    return updated


@app.post("/api/analyze", response_model=AnalyzeResponse)
async def analyze_opportunity(payload: AnalyzeRequest) -> AnalyzeResponse:
    url = (payload.url or "").strip()
    raw_text = (payload.raw_text or "").strip()
    if not url and not raw_text:
        raise HTTPException(status_code=400, detail="Provide an opportunity URL or paste the posting text.")

    page_title = ""
    warnings: list[str] = []

    if url and not raw_text:
        try:
            page_title, fetched_text = await fetch_url_content(url)
            raw_text = fetched_text
        except Exception as exc:
            warnings.append(f"Could not fetch webpage directly ({type(exc).__name__}). Analyzing URL metadata instead.")
            raw_text = f"Opportunity at {url}"

    engine_used = "python_nlp"
    extracted = await extract_with_gemini(raw_text, url=url)
    if extracted is not None:
        engine_used = "gemini"
    else:
        extracted = extract_with_python_nlp(raw_text, url=url, page_title=page_title)

    if extracted.trust and extracted.trust.level == "caution":
        warnings.append("Caution: Verification flagged potential scam signs on this posting. Confirm directly with the official organization.")

    profile = get_student_profile()
    if payload.save_to_hub:
        record, _created = save_opportunity(extracted)
    else:
        record = OpportunityRecord(
            **extracted.model_dump(),
            id="preview-unsaved",
            created_at="",
            is_expired=False,
        )

    score, checks = evaluate_match(record, profile)
    record.match_score = score
    record.eligibility_checks = checks

    return AnalyzeResponse(
        engine_used=engine_used,
        is_cs_relevant=matches_department(record.departments, profile.department),
        cs_relevance_score=extracted.cs_relevance_score,
        opportunity=record,
        warnings=warnings,
    )


@app.post("/api/sync", response_model=SyncResponse)
async def trigger_sync() -> SyncResponse:
    global LAST_SYNC_AT
    res = await sync_live_opportunities()
    LAST_SYNC_AT = datetime.now(timezone.utc).isoformat()
    return res


@app.get("/api/alerts/settings", response_model=AlertSettings)
async def read_alert_settings() -> AlertSettings:
    return get_alert_settings()


@app.put("/api/alerts/settings", response_model=AlertSettings)
async def update_alert_settings(settings: AlertSettings) -> AlertSettings:
    return save_alert_settings(settings)


@app.get("/api/alerts/logs", response_model=list[AlertLog])
async def read_alert_logs() -> list[AlertLog]:
    return list_alert_logs(limit=20)


@app.post("/api/alerts/send", response_model=AlertDispatchResponse)
async def dispatch_alerts(payload: AlertTestRequest) -> AlertDispatchResponse:
    settings = get_alert_settings()
    profile = get_student_profile()
    all_opps = _enrich_with_profile(list_opportunities(), profile)

    matching = [
        opp
        for opp in all_opps
        if not opp.is_expired
        and opp.category in settings.categories
        and (opp.match_score or 0) >= settings.min_match_score
        and (not settings.department_only or matches_department(opp.departments, profile.department))
    ]
    matching.sort(key=lambda r: r.match_score or 0, reverse=True)
    if not matching:
        matching = sorted(all_opps, key=lambda r: r.match_score or 0, reverse=True)[:5]

    dispatched: list[AlertLog] = []
    if payload.channel in ("email", "both"):
        email_log = send_email_alert(settings, profile, matching, mode=payload.mode)
        save_alert_log(email_log)
        dispatched.append(email_log)

    if payload.channel in ("telegram", "both"):
        tg_log = await send_telegram_alert(settings, profile, matching, mode=payload.mode)
        save_alert_log(tg_log)
        dispatched.append(tg_log)

    return AlertDispatchResponse(
        logs=dispatched,
        smtp_configured=is_smtp_configured(),
        telegram_configured=is_telegram_configured(settings),
    )


@app.get("/api/stats")
async def get_stats() -> dict[str, int]:
    items = list_opportunities()
    return {
        "total": len(items),
        "graduate_trainee": sum(1 for i in items if i.category == "graduate_trainee"),
        "masters_scholarship": sum(1 for i in items if i.category == "masters_scholarship"),
        "internship": sum(1 for i in items if i.category == "internship"),
        "nysc_ppa": sum(1 for i in items if i.category == "nysc_ppa"),
        "nigeria": sum(1 for i in items if i.region_scope == "nigeria"),
        "international": sum(1 for i in items if i.region_scope in ("international", "remote")),
        "tracked": sum(1 for i in items if i.tracker_status != "none"),
    }


# ------------------------------------------------------------------
# Single-Service Production Hosting: Serve compiled React frontend
# ------------------------------------------------------------------
_default_dist = Path(__file__).resolve().parent.parent / "frontend" / "dist"
FRONTEND_DIST = Path(os.getenv("FRONTEND_DIST_DIR", str(_default_dist)))

if (FRONTEND_DIST / "index.html").is_file():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/favicon.svg", include_in_schema=False)
    async def serve_favicon():
        fav = FRONTEND_DIST / "favicon.svg"
        if fav.is_file():
            return FileResponse(str(fav), media_type="image/svg+xml")
        raise HTTPException(status_code=404)

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API endpoint not found")
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
