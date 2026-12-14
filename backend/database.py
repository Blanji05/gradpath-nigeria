from __future__ import annotations

import json
import os
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any

from intelligence import assess_trust, is_deadline_expired, normalize_url
from models import (
    AlertLog,
    AlertSettings,
    OpportunityBase,
    OpportunityRecord,
    StudentProfile,
    TrackerStatus,
)
from seed_data import SEED_OPPORTUNITIES

_DEFAULT_DB_PATH = (
    "/tmp/opportunities.db"
    if os.getenv("VERCEL")
    else os.path.join(os.path.dirname(__file__), "opportunities.db")
)
DB_PATH = os.getenv("DATABASE_PATH", _DEFAULT_DB_PATH)
_DB_INITIALIZED_PATH: str | None = None


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def ensure_db_ready() -> None:
    """Ensure SQLite tables and seed data exist (safe for serverless cold starts)."""
    global _DB_INITIALIZED_PATH
    if _DB_INITIALIZED_PATH == DB_PATH and os.path.exists(DB_PATH):
        return
    init_db()
    _DB_INITIALIZED_PATH = DB_PATH


def init_db() -> None:
    with get_connection() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS opportunities (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                organization TEXT NOT NULL,
                category TEXT NOT NULL,
                region_scope TEXT NOT NULL,
                country TEXT NOT NULL,
                location TEXT NOT NULL,
                nigeria_state TEXT,
                funding_type TEXT NOT NULL,
                summary TEXT NOT NULL,
                apply_url TEXT NOT NULL,
                normalized_url TEXT NOT NULL,
                source_name TEXT NOT NULL,
                deadline TEXT,
                is_rolling INTEGER NOT NULL DEFAULT 0,
                departments_json TEXT NOT NULL DEFAULT '["Computer Science"]',
                cs_subfields_json TEXT NOT NULL,
                min_cgpa TEXT,
                requires_nysc INTEGER NOT NULL DEFAULT 0,
                allowed_statuses_json TEXT NOT NULL,
                requires_english_test INTEGER NOT NULL DEFAULT 0,
                requires_gre INTEGER NOT NULL DEFAULT 0,
                requirements_json TEXT NOT NULL,
                benefits_json TEXT NOT NULL,
                application_method TEXT NOT NULL DEFAULT 'online_portal',
                contact_info TEXT,
                how_to_apply_steps_json TEXT NOT NULL DEFAULT '[]',
                cs_relevance_score INTEGER NOT NULL DEFAULT 90,
                trust_json TEXT NOT NULL,
                tracker_status TEXT NOT NULL DEFAULT 'none',
                created_at TEXT NOT NULL
            )
            """
        )

        # Safe schema migration for existing opportunities.db
        cols = {row["name"] for row in conn.execute("PRAGMA table_info(opportunities)").fetchall()}
        if "nigeria_state" not in cols:
            conn.execute("ALTER TABLE opportunities ADD COLUMN nigeria_state TEXT")
        if "departments_json" not in cols:
            conn.execute(
                "ALTER TABLE opportunities ADD COLUMN departments_json TEXT NOT NULL DEFAULT '[\"Computer Science\"]'"
            )
        if "application_method" not in cols:
            conn.execute(
                "ALTER TABLE opportunities ADD COLUMN application_method TEXT NOT NULL DEFAULT 'online_portal'"
            )
        if "contact_info" not in cols:
            conn.execute("ALTER TABLE opportunities ADD COLUMN contact_info TEXT")
        if "how_to_apply_steps_json" not in cols:
            conn.execute(
                "ALTER TABLE opportunities ADD COLUMN how_to_apply_steps_json TEXT NOT NULL DEFAULT '[]'"
            )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS student_profile (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                profile_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS alert_settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                settings_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS alert_logs (
                id TEXT PRIMARY KEY,
                channel TEXT NOT NULL,
                recipient TEXT NOT NULL,
                subject TEXT NOT NULL,
                status TEXT NOT NULL,
                detail TEXT NOT NULL,
                preview_text TEXT NOT NULL,
                opportunities_count INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.commit()
    sync_seed_data()


def sync_seed_data() -> None:
    """Upsert curated seed records so new NYSC PPA and multi-department scholarships appear without wiping tracker state."""
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        for item in SEED_OPPORTUNITIES:
            trust = assess_trust(item["apply_url"], item["summary"]).model_dump()
            existing = conn.execute("SELECT id, tracker_status FROM opportunities WHERE id = ?", (item["id"],)).fetchone()
            if existing:
                conn.execute(
                    """
                    UPDATE opportunities SET
                        title = ?, organization = ?, category = ?, region_scope = ?, country = ?,
                        location = ?, nigeria_state = ?, funding_type = ?, summary = ?,
                        apply_url = ?, normalized_url = ?, source_name = ?, deadline = ?,
                        is_rolling = ?, departments_json = ?, cs_subfields_json = ?,
                        min_cgpa = ?, requires_nysc = ?, allowed_statuses_json = ?,
                        requires_english_test = ?, requires_gre = ?, requirements_json = ?,
                        benefits_json = ?, application_method = ?, contact_info = ?,
                        how_to_apply_steps_json = ?, cs_relevance_score = ?, trust_json = ?
                    WHERE id = ?
                    """,
                    (
                        item["title"],
                        item["organization"],
                        item["category"],
                        item["region_scope"],
                        item["country"],
                        item["location"],
                        item.get("nigeria_state"),
                        item["funding_type"],
                        item["summary"],
                        item["apply_url"],
                        normalize_url(item["apply_url"]),
                        item["source_name"],
                        item.get("deadline"),
                        1 if item.get("is_rolling") else 0,
                        json.dumps(item.get("departments", ["All Departments"])),
                        json.dumps(item.get("cs_subfields", [])),
                        item.get("min_cgpa"),
                        1 if item.get("requires_nysc") else 0,
                        json.dumps(item.get("allowed_statuses", [])),
                        1 if item.get("requires_english_test") else 0,
                        1 if item.get("requires_gre") else 0,
                        json.dumps(item.get("requirements", [])),
                        json.dumps(item.get("benefits", [])),
                        item.get("application_method", "online_portal"),
                        item.get("contact_info"),
                        json.dumps(item.get("how_to_apply_steps", [])),
                        item.get("cs_relevance_score", 90),
                        json.dumps(trust),
                        item["id"],
                    ),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO opportunities (
                        id, title, organization, category, region_scope, country, location,
                        nigeria_state, funding_type, summary, apply_url, normalized_url, source_name,
                        deadline, is_rolling, departments_json, cs_subfields_json, min_cgpa, requires_nysc,
                        allowed_statuses_json, requires_english_test, requires_gre,
                        requirements_json, benefits_json, application_method, contact_info,
                        how_to_apply_steps_json, cs_relevance_score, trust_json,
                        tracker_status, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        item["id"],
                        item["title"],
                        item["organization"],
                        item["category"],
                        item["region_scope"],
                        item["country"],
                        item["location"],
                        item.get("nigeria_state"),
                        item["funding_type"],
                        item["summary"],
                        item["apply_url"],
                        normalize_url(item["apply_url"]),
                        item["source_name"],
                        item.get("deadline"),
                        1 if item.get("is_rolling") else 0,
                        json.dumps(item.get("departments", ["All Departments"])),
                        json.dumps(item.get("cs_subfields", [])),
                        item.get("min_cgpa"),
                        1 if item.get("requires_nysc") else 0,
                        json.dumps(item.get("allowed_statuses", [])),
                        1 if item.get("requires_english_test") else 0,
                        1 if item.get("requires_gre") else 0,
                        json.dumps(item.get("requirements", [])),
                        json.dumps(item.get("benefits", [])),
                        item.get("application_method", "online_portal"),
                        item.get("contact_info"),
                        json.dumps(item.get("how_to_apply_steps", [])),
                        item.get("cs_relevance_score", 90),
                        json.dumps(trust),
                        "none",
                        now,
                    ),
                )
        conn.commit()


def _row_to_record(row: sqlite3.Row) -> OpportunityRecord:
    deadline = row["deadline"]
    depts_raw = row["departments_json"] if "departments_json" in row.keys() else '["Computer Science"]'
    raw_steps = (
        json.loads(row["how_to_apply_steps_json"] or "[]")
        if "how_to_apply_steps_json" in row.keys()
        else []
    )
    if not raw_steps:
        raw_steps = [
            "Click the direct opportunity link to open the official application page.",
            "Review eligibility requirements, upload your tailored CV and documents, and submit before the deadline.",
        ]
    return OpportunityRecord(
        id=row["id"],
        title=row["title"],
        organization=row["organization"],
        category=row["category"],
        region_scope=row["region_scope"],
        country=row["country"],
        location=row["location"],
        nigeria_state=row["nigeria_state"] if "nigeria_state" in row.keys() else None,
        funding_type=row["funding_type"],
        summary=row["summary"],
        apply_url=row["apply_url"],
        source_name=row["source_name"],
        deadline=deadline,
        is_rolling=bool(row["is_rolling"]),
        departments=json.loads(depts_raw or '["Computer Science"]'),
        cs_subfields=json.loads(row["cs_subfields_json"]),
        min_cgpa=row["min_cgpa"],
        requires_nysc=bool(row["requires_nysc"]),
        allowed_statuses=json.loads(row["allowed_statuses_json"]),
        requires_english_test=bool(row["requires_english_test"]),
        requires_gre=bool(row["requires_gre"]),
        requirements=json.loads(row["requirements_json"]),
        benefits=json.loads(row["benefits_json"]),
        application_method=row["application_method"] if "application_method" in row.keys() and row["application_method"] else "online_portal",
        contact_info=row["contact_info"] if "contact_info" in row.keys() else None,
        how_to_apply_steps=raw_steps,
        cs_relevance_score=row["cs_relevance_score"],
        trust=json.loads(row["trust_json"]),
        tracker_status=row["tracker_status"],
        created_at=row["created_at"],
        is_expired=is_deadline_expired(deadline),
    )


def list_opportunities() -> list[OpportunityRecord]:
    with get_connection() as conn:
        rows = conn.execute("SELECT * FROM opportunities ORDER BY created_at DESC").fetchall()
    return [_row_to_record(r) for r in rows]


def get_opportunity_by_id(opp_id: str) -> OpportunityRecord | None:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM opportunities WHERE id = ?", (opp_id,)).fetchone()
    return _row_to_record(row) if row else None


def find_duplicate(title: str, organization: str, apply_url: str) -> OpportunityRecord | None:
    norm_url = normalize_url(apply_url)
    with get_connection() as conn:
        if norm_url and norm_url not in {"example.org", ""}:
            row = conn.execute(
                "SELECT * FROM opportunities WHERE normalized_url = ? AND lower(title) = ?",
                (norm_url, title.strip().lower()),
            ).fetchone()
            if row:
                return _row_to_record(row)
        row = conn.execute(
            "SELECT * FROM opportunities WHERE lower(title) = ? AND lower(organization) = ?",
            (title.strip().lower(), organization.strip().lower()),
        ).fetchone()
    return _row_to_record(row) if row else None


def save_opportunity(opp: OpportunityBase) -> tuple[OpportunityRecord, bool]:
    existing = find_duplicate(opp.title, opp.organization, opp.apply_url)
    if existing:
        return existing, False

    opp_id = f"opp-{uuid.uuid4().hex[:10]}"
    now = datetime.now(timezone.utc).isoformat()
    trust_data: dict[str, Any] = (
        opp.trust.model_dump() if opp.trust else assess_trust(opp.apply_url, opp.summary).model_dump()
    )

    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO opportunities (
                id, title, organization, category, region_scope, country, location,
                nigeria_state, funding_type, summary, apply_url, normalized_url, source_name,
                deadline, is_rolling, departments_json, cs_subfields_json, min_cgpa, requires_nysc,
                allowed_statuses_json, requires_english_test, requires_gre,
                requirements_json, benefits_json, application_method, contact_info,
                how_to_apply_steps_json, cs_relevance_score, trust_json,
                tracker_status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                opp_id,
                opp.title,
                opp.organization,
                opp.category,
                opp.region_scope,
                opp.country,
                opp.location,
                opp.nigeria_state,
                opp.funding_type,
                opp.summary,
                opp.apply_url,
                normalize_url(opp.apply_url),
                opp.source_name,
                opp.deadline,
                1 if opp.is_rolling else 0,
                json.dumps(opp.departments),
                json.dumps(opp.cs_subfields),
                opp.min_cgpa,
                1 if opp.requires_nysc else 0,
                json.dumps(opp.allowed_statuses),
                1 if opp.requires_english_test else 0,
                1 if opp.requires_gre else 0,
                json.dumps(opp.requirements),
                json.dumps(opp.benefits),
                opp.application_method,
                opp.contact_info,
                json.dumps(opp.how_to_apply_steps),
                opp.cs_relevance_score,
                json.dumps(trust_data),
                "none",
                now,
            ),
        )
        conn.commit()
    created = get_opportunity_by_id(opp_id)
    assert created is not None
    return created, True


def update_tracker_status(opp_id: str, status: TrackerStatus) -> OpportunityRecord | None:
    with get_connection() as conn:
        cur = conn.execute("UPDATE opportunities SET tracker_status = ? WHERE id = ?", (status, opp_id))
        conn.commit()
        if cur.rowcount == 0:
            return None
    return get_opportunity_by_id(opp_id)


def get_student_profile() -> StudentProfile:
    with get_connection() as conn:
        row = conn.execute("SELECT profile_json FROM student_profile WHERE id = 1").fetchone()
    if not row:
        default_profile = StudentProfile()
        save_student_profile(default_profile)
        return default_profile
    return StudentProfile(**json.loads(row["profile_json"]))


def save_student_profile(profile: StudentProfile) -> StudentProfile:
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO student_profile (id, profile_json, updated_at)
            VALUES (1, ?, ?)
            ON CONFLICT(id) DO UPDATE SET profile_json = excluded.profile_json, updated_at = excluded.updated_at
            """,
            (profile.model_dump_json(), now),
        )
        conn.commit()
    return profile


def get_alert_settings() -> AlertSettings:
    with get_connection() as conn:
        row = conn.execute("SELECT settings_json FROM alert_settings WHERE id = 1").fetchone()
    if not row:
        default_settings = AlertSettings()
        save_alert_settings(default_settings)
        return default_settings
    return AlertSettings(**json.loads(row["settings_json"]))


def save_alert_settings(settings: AlertSettings) -> AlertSettings:
    now = datetime.now(timezone.utc).isoformat()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO alert_settings (id, settings_json, updated_at)
            VALUES (1, ?, ?)
            ON CONFLICT(id) DO UPDATE SET settings_json = excluded.settings_json, updated_at = excluded.updated_at
            """,
            (settings.model_dump_json(), now),
        )
        conn.commit()
    return settings


def save_alert_log(log: AlertLog) -> AlertLog:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO alert_logs (
                id, channel, recipient, subject, status, detail, preview_text, opportunities_count, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                log.id,
                log.channel,
                log.recipient,
                log.subject,
                log.status,
                log.detail,
                log.preview_text,
                log.opportunities_count,
                log.created_at,
            ),
        )
        conn.commit()
    return log


def list_alert_logs(limit: int = 20) -> list[AlertLog]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM alert_logs ORDER BY created_at DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return [
        AlertLog(
            id=r["id"],
            channel=r["channel"],
            recipient=r["recipient"],
            subject=r["subject"],
            status=r["status"],
            detail=r["detail"],
            preview_text=r["preview_text"],
            opportunities_count=r["opportunities_count"],
            created_at=r["created_at"],
        )
        for r in rows
    ]
