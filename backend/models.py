from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field

CategoryType = Literal["graduate_trainee", "masters_scholarship", "internship", "nysc_ppa"]
RegionScope = Literal["nigeria", "international", "remote"]
ApplicationMethod = Literal[
    "online_portal",
    "email_or_contact",
    "in_person_or_letter",
    "portal_plus_nomination",
]
AcademicStatus = Literal[
    "undergraduate_200_300",
    "undergraduate_400_siwes",
    "final_year",
    "fresh_graduate",
    "experienced_graduate",
]
CgpaBand = Literal["first_class", "second_class_upper", "second_class_lower", "third_class"]
NyscStatus = Literal["not_started", "ongoing", "completed", "exempted"]
TrackerStatus = Literal["none", "saved", "preparing", "applied", "interview"]

DEPARTMENTS: list[str] = [
    "Computer Science",
    "Engineering",
    "Business & Economics",
    "Accounting & Finance",
    "Medicine & Health Sciences",
    "Natural & Physical Sciences",
    "Law & Social Sciences",
    "Agriculture & Environment",
    "Arts & Communication",
]

SOUTH_WEST_STATES: list[str] = ["Lagos", "Ogun", "Oyo", "Osun", "Ondo", "Ekiti"]


class StudentProfile(BaseModel):
    full_name: str = Field(default="Applicant")
    department: str = Field(default="Computer Science")
    academic_status: AcademicStatus = Field(default="fresh_graduate")
    cgpa_band: CgpaBand = Field(default="second_class_upper")
    nysc_status: NyscStatus = Field(default="completed")
    target_region: Literal["all", "nigeria", "international", "remote"] = Field(default="all")
    preferred_sw_state: str = Field(default="all")
    interests: list[str] = Field(
        default_factory=lambda: ["Software Engineering", "AI & Machine Learning", "Backend & Cloud"]
    )
    has_english_test: bool = Field(default=False)
    has_gre: bool = Field(default=False)


class EligibilityCheckItem(BaseModel):
    criterion: str
    status: Literal["pass", "warning", "gap"]
    detail: str


class TrustAssessment(BaseModel):
    score: int = Field(ge=0, le=100)
    level: Literal["verified", "standard", "caution"]
    domain: str
    reasons: list[str]


class OpportunityBase(BaseModel):
    title: str
    organization: str
    category: CategoryType
    region_scope: RegionScope
    country: str
    location: str
    nigeria_state: str | None = None
    funding_type: str
    summary: str
    apply_url: str
    source_name: str = "Verified Directory"
    deadline: str | None = None
    is_rolling: bool = False
    departments: list[str] = Field(default_factory=lambda: ["Computer Science"])
    cs_subfields: list[str] = Field(default_factory=list)
    min_cgpa: CgpaBand | None = None
    requires_nysc: bool = False
    allowed_statuses: list[AcademicStatus] = Field(default_factory=list)
    requires_english_test: bool = False
    requires_gre: bool = False
    requirements: list[str] = Field(default_factory=list)
    benefits: list[str] = Field(default_factory=list)
    application_method: ApplicationMethod = Field(default="online_portal")
    contact_info: str | None = None
    how_to_apply_steps: list[str] = Field(default_factory=list)
    cs_relevance_score: int = Field(default=90, ge=0, le=100)
    trust: TrustAssessment | None = None


class OpportunityRecord(OpportunityBase):
    id: str
    created_at: str
    is_expired: bool = False
    tracker_status: TrackerStatus = "none"
    match_score: int | None = None
    eligibility_checks: list[EligibilityCheckItem] = Field(default_factory=list)


class AnalyzeRequest(BaseModel):
    url: str | None = None
    raw_text: str | None = None
    save_to_hub: bool = True


class AnalyzeResponse(BaseModel):
    engine_used: Literal["gemini", "python_nlp"]
    is_cs_relevant: bool
    cs_relevance_score: int
    opportunity: OpportunityRecord
    warnings: list[str] = Field(default_factory=list)


class TrackerUpdateRequest(BaseModel):
    tracker_status: TrackerStatus


class SyncResponse(BaseModel):
    added_count: int
    skipped_duplicates: int
    sources_checked: list[str]
    errors: list[str] = Field(default_factory=list)


class AlertSettings(BaseModel):
    email_enabled: bool = False
    email_address: str = ""
    telegram_enabled: bool = False
    telegram_chat_id: str = ""
    telegram_bot_token: str = ""
    frequency: Literal["instant", "daily", "weekly"] = "daily"
    min_match_score: int = Field(default=70, ge=0, le=100)
    deadline_days_before: int = Field(default=7, ge=1, le=30)
    categories: list[CategoryType] = Field(
        default_factory=lambda: ["graduate_trainee", "masters_scholarship", "internship", "nysc_ppa"]
    )
    department_only: bool = True


class AlertLog(BaseModel):
    id: str
    channel: Literal["email", "telegram"]
    recipient: str
    subject: str
    status: Literal["sent", "simulated", "failed"]
    detail: str
    preview_text: str
    opportunities_count: int = 0
    created_at: str


class AlertTestRequest(BaseModel):
    channel: Literal["email", "telegram", "both"] = "both"
    mode: Literal["test", "digest"] = "digest"


class AlertDispatchResponse(BaseModel):
    logs: list[AlertLog]
    smtp_configured: bool
    telegram_configured: bool
