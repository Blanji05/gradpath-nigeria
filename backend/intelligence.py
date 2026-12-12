from __future__ import annotations

import json
import os
import re
from datetime import date, datetime
from urllib.parse import urlparse

import httpx
from bs4 import BeautifulSoup

from models import (
    AcademicStatus,
    CategoryType,
    CgpaBand,
    EligibilityCheckItem,
    OpportunityBase,
    RegionScope,
    SOUTH_WEST_STATES,
    StudentProfile,
    TrustAssessment,
)

CS_SUBFIELD_KEYWORDS: dict[str, list[str]] = {
    "Software Engineering": [
        "software engineer",
        "software development",
        "computer science",
        "algorithms",
        "data structures",
        "full stack",
        "full-stack",
        "java",
        "python",
        "typescript",
        "javascript",
        "c++",
        "c#",
        "golang",
        "programming",
        "swe",
        "developer",
    ],
    "AI & Machine Learning": [
        "artificial intelligence",
        "machine learning",
        "deep learning",
        "nlp",
        "natural language",
        "computer vision",
        "llm",
        "neural network",
        "ml ",
        " ai ",
        "pytorch",
        "tensorflow",
    ],
    "Data Science": [
        "data science",
        "data analytics",
        "data engineer",
        "big data",
        "statistics",
        "sql",
        "analytics",
        "business intelligence",
    ],
    "Cybersecurity": [
        "cybersecurity",
        "cyber security",
        "information security",
        "infosec",
        "penetration testing",
        "network security",
        "cryptography",
        "soc analyst",
        "devsecops",
    ],
    "Backend & Cloud": [
        "cloud",
        "aws",
        "azure",
        "gcp",
        "kubernetes",
        "docker",
        "backend",
        "distributed systems",
        "microservices",
        "devops",
        "api",
    ],
    "Web Frontend": ["frontend", "front-end", "react", "vue", "next.js", "html", "css", "web development"],
    "Mobile Development": ["android", "ios", "flutter", "react native", "kotlin", "swift", "mobile app"],
    "Systems & Embedded": ["embedded", "operating system", "kernel", "firmware", "iot", "robotics", "hardware", "rust"],
}

DEPARTMENT_KEYWORDS: dict[str, list[str]] = {
    "Computer Science": [
        "computer science",
        "software",
        "artificial intelligence",
        "machine learning",
        "cybersecurity",
        "data science",
        "computing",
        "ict",
        "python",
        "developer",
        "information technology",
    ],
    "Engineering": [
        "engineering",
        "mechanical",
        "electrical",
        "civil engineering",
        "chemical engineering",
        "petroleum",
        "mechatronics",
        "b.eng",
    ],
    "Business & Economics": [
        "economics",
        "business administration",
        "management",
        "marketing",
        "supply chain",
        "strategy",
        "mba",
        "entrepreneurship",
    ],
    "Accounting & Finance": [
        "accounting",
        "finance",
        "audit",
        "tax",
        "banking",
        "ican",
        "acca",
        "actuarial",
        "investment",
    ],
    "Medicine & Health Sciences": [
        "medicine",
        "public health",
        "nursing",
        "pharmacy",
        "epidemiology",
        "medical",
        "clinical",
        "mbbs",
        "mph",
        "biomedical",
    ],
    "Natural & Physical Sciences": [
        "biology",
        "biochemistry",
        "microbiology",
        "chemistry",
        "physics",
        "mathematics",
        "geoscience",
        "geology",
        "statistics",
        "laboratory",
    ],
    "Law & Social Sciences": [
        "law",
        "llm",
        "legal",
        "political science",
        "sociology",
        "international relations",
        "public policy",
        "governance",
        "psychology",
    ],
    "Agriculture & Environment": [
        "agriculture",
        "agronomy",
        "agricultural",
        "environment",
        "climate",
        "forestry",
        "food science",
        "sustainability",
        "iita",
    ],
    "Arts & Communication": [
        "mass communication",
        "journalism",
        "media",
        "public relations",
        "english",
        "linguistics",
        "humanities",
        "communications",
        "technical writing",
    ],
}

TRUSTED_DOMAINS = {
    "ptdf.gov.ng",
    "scholarship.ptdf.gov.ng",
    "nitda.gov.ng",
    "chevening.org",
    "cscuk.fcdo.gov.uk",
    "eacea.ec.europa.eu",
    "daad.de",
    "stipendiumhungaricum.hu",
    "africa.engineering.cmu.edu",
    "mastercardfdn.org",
    "ng.usembassy.gov",
    "tdr.who.int",
    "ng.emb-japan.go.jp",
    "interswitchgroup.com",
    "mtn.ng",
    "moniepoint.com",
    "paystack.com",
    "accessbankplc.com",
    "kpmg.com",
    "nigerialng.com",
    "bloomberg.com",
    "google.com",
    "summerofcode.withgoogle.com",
    "buildyourfuture.withgoogle.com",
    "careers.microsoft.com",
    "careers.mastercard.com",
    "outreachy.org",
    "shell.com.ng",
    "worldbank.org",
    "iita.org",
    "ui.edu.ng",
    "oauife.edu.ng",
    "futa.edu.ng",
    "covenantuniversity.edu.ng",
    "abuad.edu.ng",
    "nestle-cwa.com",
    "remotive.com",
    "arbeitnow.com",
    "jobicy.com",
    "accessbankplc.workable.com",
    "careers.accessbankplc.com",
    "apps.ng.kpmg.com",
    "nlng.com",
    "boards.greenhouse.io",
    "bloomberg.avature.net",
    "eservice.iita.org",
    "intecu.oauife.edu.ng",
    "apply.stipendiumhungaricum.hu",
    "www2.daad.de",
    "studyinchina.csc.edu.cn",
    "australiaawardsafrica.org",
    "studyinkorea.go.kr",
    "si.se",
    "educanada.ca",
}

TRUSTED_TLDS = (".gov", ".gov.ng", ".edu", ".edu.ng", ".ac.uk", ".europa.eu", ".who.int")

SCAM_RED_FLAGS = [
    "processing fee",
    "registration fee",
    "pay to apply",
    "whatsapp only",
    "send cv to gmail",
    "guaranteed visa",
    "pay a token",
    "refundable fee",
    "wire transfer",
]

CGPA_RANK: dict[CgpaBand, int] = {
    "first_class": 4,
    "second_class_upper": 3,
    "second_class_lower": 2,
    "third_class": 1,
}

CGPA_LABELS: dict[CgpaBand, str] = {
    "first_class": "First Class (4.50+)",
    "second_class_upper": "Second Class Upper (2:1)",
    "second_class_lower": "Second Class Lower (2:2)",
    "third_class": "Third Class",
}

STATUS_LABELS: dict[AcademicStatus, str] = {
    "undergraduate_200_300": "200L–300L Undergraduate",
    "undergraduate_400_siwes": "400L / SIWES Student",
    "final_year": "Final Year Student",
    "fresh_graduate": "Fresh Graduate (0–2 yrs)",
    "experienced_graduate": "Experienced Graduate (2+ yrs)",
}

NIGERIA_KEYWORDS = [
    "nigeria",
    "lagos",
    "abuja",
    "port harcourt",
    "ibadan",
    "ogun",
    "oyo",
    "osun",
    "ondo",
    "ekiti",
    "akure",
    "ile-ife",
    "ado-ekiti",
    "abeokuta",
    "ota",
    "nysc",
    "ppa",
    "siwes",
    "ptdf",
    "nitda",
    "naira",
    "ngn",
    "₦",
]

SW_STATE_HINTS: dict[str, list[str]] = {
    "Lagos": ["lagos", "yaba", "victoria island", "lekki", "ikeja", "ikoyi"],
    "Ogun": ["ogun", "abeokuta", "ota", "agbara", "sagamu", "ilishan", "covenant university", "babcock"],
    "Oyo": ["oyo", "ibadan", "iita", "ogbomoso", "university of ibadan"],
    "Osun": ["osun", "osogbo", "ile-ife", "oau", "ife"],
    "Ondo": ["ondo", "akure", "futa"],
    "Ekiti": ["ekiti", "ado-ekiti", "abuad", "oye-ekiti"],
}

INTERNATIONAL_COUNTRIES = [
    "United Kingdom",
    "Germany",
    "United States",
    "Canada",
    "Ireland",
    "France",
    "Netherlands",
    "Hungary",
    "Japan",
    "Sweden",
    "Finland",
    "Rwanda",
    "Switzerland",
    "Australia",
    "Poland",
    "South Africa",
    "Ghana",
    "European Union",
]


def normalize_url(url: str) -> str:
    cleaned = (url or "").strip()
    if not cleaned:
        return ""
    if not cleaned.startswith(("http://", "https://")):
        cleaned = f"https://{cleaned}"
    parsed = urlparse(cleaned)
    host = parsed.netloc.lower().removeprefix("www.")
    path = parsed.path.rstrip("/")
    return f"{host}{path}"


def assess_trust(url: str, raw_text: str = "") -> TrustAssessment:
    parsed = urlparse(url if url.startswith(("http://", "https://")) else f"https://{url}")
    domain = (parsed.netloc or "").lower().removeprefix("www.")
    lower_text = raw_text.lower()

    score = 65
    reasons: list[str] = []

    if parsed.scheme == "https" or not parsed.scheme:
        score += 5
    else:
        score -= 15
        reasons.append("Link does not use HTTPS encryption.")

    if domain in TRUSTED_DOMAINS or any(domain.endswith(f".{d}") for d in TRUSTED_DOMAINS):
        score += 30
        reasons.append(f"Verified official employer, university, or scholarship domain ({domain}).")
    elif domain.endswith(TRUSTED_TLDS):
        score += 25
        reasons.append(f"Official academic, government, or international agency domain ({domain}).")
    elif domain in {"docs.google.com", "forms.gle", "bit.ly", "tinyurl.com"}:
        score -= 20
        reasons.append("Shortened link or generic form — verify the host organization before sharing sensitive documents.")
    elif not domain:
        score -= 15
        reasons.append("No official application URL provided yet.")
    else:
        reasons.append(f"Standard web domain ({domain}) — confirm the listing matches the organization's official portal.")

    for flag in SCAM_RED_FLAGS:
        if flag in lower_text:
            score -= 35
            reasons.append(f"Red flag detected in text: '{flag}'. Legitimate scholarships, graduate schemes, and NYSC PPAs never charge fees.")

    score = max(0, min(100, score))
    if score >= 85:
        level = "verified"
    elif score >= 55:
        level = "standard"
    else:
        level = "caution"

    return TrustAssessment(score=score, level=level, domain=domain or "text-submission", reasons=reasons)


def detect_subfields(text: str) -> list[str]:
    padded = f" {text.lower()} "
    matched = [sf for sf, kws in CS_SUBFIELD_KEYWORDS.items() if any(kw in padded for kw in kws)]
    return matched or ["Software Engineering"]


def detect_departments(text: str) -> list[str]:
    padded = f" {text.lower()} "
    if any(k in padded for k in ["all disciplines", "any discipline", "all departments", "any field", "all faculties"]):
        depts = ["All Departments"]
    else:
        depts = []
    for dept, kws in DEPARTMENT_KEYWORDS.items():
        if any(kw in padded for kw in kws):
            depts.append(dept)
    return depts or ["All Departments"]


def detect_sw_state(text: str) -> str | None:
    lower = text.lower()
    for state, hints in SW_STATE_HINTS.items():
        if any(h in lower for h in hints):
            return state
    return None


def score_cs_relevance(text: str) -> int:
    padded = f" {text.lower()} "
    core_anchors = [
        "computer science",
        "software engineer",
        "software engineering",
        "software developer",
        "computer engineering",
        "informatics",
    ]
    strong_terms = [
        "data science",
        "artificial intelligence",
        "machine learning",
        "cybersecurity",
        "cyber security",
        "siwes",
        "information technology",
        "computing",
        "backend",
        "frontend",
        "full stack",
        "devops",
        "cloud engineer",
        "algorithms",
        "python",
        "javascript",
        "typescript",
        "java",
        "golang",
        "c++",
        "open source",
        "developer",
    ]
    general_tech = ["stem", "technology", "digital", "ict", "analytics", "it ", "engineering", "tech "]
    non_cs_only = ["nursing", "medicine", "mbbs", "law school", "accounting only", "agriculture only", "pharmacy"]

    score = 20
    anchor_hits = sum(1 for t in core_anchors if t in padded)
    if anchor_hits > 0:
        score += 32 + min(18, (anchor_hits - 1) * 10)

    hits = sum(1 for t in strong_terms if t in padded)
    score += min(48, hits * 14)

    gen_hits = sum(1 for t in general_tech if t in padded)
    score += min(15, gen_hits * 5)

    if any(bad in padded for bad in non_cs_only) and anchor_hits == 0 and hits == 0:
        score -= 25

    return max(5, min(100, score))


def extract_deadline(text: str) -> tuple[str | None, bool]:
    if re.search(r"\b(rolling|open until filled|ongoing|year[- ]round)\b", text, re.I):
        return None, True

    iso_match = re.search(r"\b(202[5-9]|203\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b", text)
    if iso_match:
        return iso_match.group(0), False

    months = (
        "January|February|March|April|May|June|July|August|September|October|November|December|"
        "Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec"
    )
    patterns = [
        rf"\b(\d{{1,2}})\s+({months})\.?,?\s+(202[5-9]|203\d)\b",
        rf"\b({months})\.?\s+(\d{{1,2}})(?:st|nd|rd|th)?,?\s+(202[5-9]|203\d)\b",
    ]
    for idx, pat in enumerate(patterns):
        m = re.search(pat, text, re.I)
        if m:
            try:
                if idx == 0:
                    day_s, mon_s, year_s = m.group(1), m.group(2), m.group(3)
                else:
                    mon_s, day_s, year_s = m.group(1), m.group(2), m.group(3)
                mon_clean = mon_s.rstrip(".")[:3].title()
                dt = datetime.strptime(f"{day_s} {mon_clean} {year_s}", "%d %b %Y")
                return dt.strftime("%Y-%m-%d"), False
            except ValueError:
                continue

    return None, True


def is_deadline_expired(deadline: str | None) -> bool:
    if not deadline:
        return False
    try:
        dt = datetime.strptime(deadline, "%Y-%m-%d").date()
        return dt < date.today()
    except ValueError:
        return False


def classify_category(text: str) -> CategoryType:
    lower = text.lower()
    ppa_score = sum(
        3 for kw in ["nysc ppa", "primary assignment", "corps member", "corper", "nysc posting", "ppa allowance", "ppa stipend", "redeploy"]
        if kw in lower
    )
    scholarship_score = sum(
        2 for kw in ["scholarship", "master's", "masters", "msc", "m.sc", "mph", "postgraduate", "fellowship", "tuition", "erasmus", "daad", "chevening", "ptdf", "fulbright", "mext"]
        if kw in lower
    )
    intern_score = sum(
        2 for kw in ["internship", "intern ", "siwes", "industrial training", "summer of code", "gsoc", "outreachy", "undergraduate intern", "co-op"]
        if kw in lower
    )
    gt_score = sum(
        2 for kw in ["graduate trainee", "entry-level", "entry level", "early career", "university graduate", "graduate programme", "graduate program", "management trainee", "dreamdevs", "fresh graduate"]
        if kw in lower
    )

    scores = [
        ("nysc_ppa", ppa_score),
        ("masters_scholarship", scholarship_score),
        ("internship", intern_score),
        ("graduate_trainee", gt_score),
    ]
    best_cat, best_score = max(scores, key=lambda x: x[1])
    return best_cat if best_score > 0 else "graduate_trainee"


def detect_region_and_country(text: str) -> tuple[RegionScope, str, str, str | None]:
    lower = text.lower()
    sw_state = detect_sw_state(text)
    has_ng = sw_state is not None or any(kw in lower for kw in NIGERIA_KEYWORDS)
    detected_foreign = [c for c in INTERNATIONAL_COUNTRIES if c.lower() in lower]
    has_uk = " uk " in f" {lower} " or "london" in lower or "united kingdom" in lower
    if has_uk and "United Kingdom" not in detected_foreign:
        detected_foreign.insert(0, "United Kingdom")
    if (" usa " in f" {lower} " or "united states" in lower) and "United States" not in detected_foreign:
        detected_foreign.append("United States")

    is_remote = any(kw in lower for kw in ["100% remote", "fully remote", "remote worldwide", "global remote", "work from anywhere"])

    if is_remote and not detected_foreign and not has_ng:
        return "remote", "Global Remote", "Remote (Open to Nigeria)", None
    if detected_foreign:
        country = " / ".join(detected_foreign[:2])
        loc = f"{country} (Open to Nigerian Applicants)" if has_ng and "scholarship" in lower else f"{country} (International)"
        return "international", country, loc, None
    if has_ng:
        if sw_state:
            return "nigeria", "Nigeria", f"{sw_state} State, Nigeria", sw_state
        city = "Abuja, Nigeria" if "abuja" in lower else "Nigeria"
        return "nigeria", "Nigeria", city, None
    if "remote" in lower:
        return "remote", "Global Remote", "Remote Worldwide", None
    return "international", "International", "International / Global", None


async def fetch_url_content(url: str) -> tuple[str, str]:
    target = url.strip()
    if not target.startswith(("http://", "https://")):
        target = f"https://{target}"
    headers = {
        "User-Agent": "GradPathDirectoryBot/1.0",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    }
    async with httpx.AsyncClient(timeout=12.0, follow_redirects=True) as client:
        resp = await client.get(target, headers=headers)
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "html.parser")
        page_title = soup.title.string.strip() if soup.title and soup.title.string else ""
        for tag in soup(["script", "style", "noscript", "svg", "footer"]):
            tag.decompose()
        text = " ".join(soup.get_text(" ").split())
        return page_title, text[:12000]


def extract_with_python_nlp(raw_text: str, url: str = "", page_title: str = "") -> OpportunityBase:
    clean_text = " ".join(raw_text.split())
    combined = f"{page_title}\n{clean_text}"
    lower = combined.lower()

    category = classify_category(combined)
    region_scope, country, location, sw_state = detect_region_and_country(combined)
    deadline, is_rolling = extract_deadline(combined)
    departments = detect_departments(combined)
    subfields = detect_subfields(combined)
    cs_score = score_cs_relevance(combined)

    title = page_title.strip()
    if not title:
        first_line = raw_text.strip().splitlines()[0] if raw_text.strip() else "Opportunity Listing"
        title = first_line[:110].strip(" -|•")
    if len(title) < 6:
        title = f"{departments[0]} {category.replace('_', ' ').title()}"

    parsed = urlparse(url if url.startswith(("http://", "https://")) else f"https://{url}") if url else None
    org = "Verified Organization"
    generic_subdomains = {"www", "careers", "career", "jobs", "apply", "portal", "scholarship", "scholarships"}
    if parsed and parsed.netloc:
        host_parts = [p for p in parsed.netloc.lower().split(".") if p]
        chosen = next((p for p in host_parts if p not in generic_subdomains), host_parts[0] if host_parts else "")
        if chosen:
            org = chosen.upper() if len(chosen) <= 4 else chosen.replace("-", " ").title()
    org_match = re.search(r"\b(?:at|by|from|organization|company|university)\s*[:\-]?\s*([A-Z][A-Za-z0-9&\s]{2,40})", raw_text)
    if org_match:
        org = org_match.group(1).strip(" .,|-")

    if "fully funded" in lower or "full tuition" in lower or "100% tuition" in lower:
        funding_type = "Fully Funded"
    elif "stipend" in lower or "allawee" in lower or "paid" in lower or "salary" in lower or "allowance" in lower:
        funding_type = "Paid / Stipend Included"
    elif "partial" in lower:
        funding_type = "Partial Funding"
    else:
        funding_type = "Check Official Portal"

    min_cgpa: CgpaBand | None = None
    if "first class" in lower or "1st class" in lower:
        min_cgpa = "first_class"
    elif "2:1" in lower or "second class upper" in lower or "upper second" in lower or "3.5" in lower:
        min_cgpa = "second_class_upper"
    elif "2:2" in lower or "second class lower" in lower:
        min_cgpa = "second_class_lower"

    requires_nysc = category != "nysc_ppa" and ("nysc" in lower and "not required" not in lower)
    requires_english = any(k in lower for k in ["ielts", "toefl", "english proficiency"])
    requires_gre = "gre" in lower and "gre not required" not in lower and "gre optional" not in lower and "without gre" not in lower

    allowed_statuses: list[AcademicStatus]
    if category == "internship":
        allowed_statuses = ["undergraduate_200_300", "undergraduate_400_siwes", "final_year"]
    elif category == "nysc_ppa":
        allowed_statuses = ["final_year", "fresh_graduate"]
    elif category == "masters_scholarship":
        allowed_statuses = ["final_year", "fresh_graduate", "experienced_graduate"]
    else:
        allowed_statuses = ["fresh_graduate", "experienced_graduate"]

    summary = clean_text[:280].rsplit(" ", 1)[0] + ("..." if len(clean_text) > 280 else "")
    if not summary:
        summary = f"{category.replace('_', ' ').title()} opportunity in {location}."

    requirements: list[str] = []
    if min_cgpa:
        requirements.append(f"Minimum degree grade: {CGPA_LABELS[min_cgpa]}")
    elif category == "masters_scholarship":
        requirements.append("Bachelor's degree & official academic transcripts in a relevant field")
    elif category == "graduate_trainee":
        requirements.append("Bachelor's degree / HND in an eligible discipline")
    elif category == "internship":
        requirements.append("Enrolled university student or recent graduate with relevant skills")

    if requires_nysc:
        requirements.append("NYSC discharge or exemption certificate required")
    if category == "nysc_ppa":
        requirements.append(f"NYSC deployment or redeployment to {sw_state or 'South West Nigeria'}")
        requirements.append("PPA request letter, NYSC call-up/posting letter & updated CV")
    if requires_english:
        requirements.append("English proficiency proof (IELTS/TOEFL or English MOI letter)")
    if requires_gre:
        requirements.append("GRE score required (check portal for waivers)")
    if category == "masters_scholarship":
        requirements.append("Statement of Purpose (SOP), academic CV & 2 reference letters")
    elif category in ("graduate_trainee", "internship"):
        requirements.append("Updated CV / portfolio and online assessment readiness")
    requirements.append(f"Eligible departments: {', '.join(departments[:3])}")

    benefits = [funding_type, f"Departments: {', '.join(departments[:3])}"]
    trust = assess_trust(url, combined)

    # Detect application method (online portal vs email/contact vs PPA request letter vs embassy/FSB)
    email_match = re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", combined)
    found_email = email_match.group(0) if email_match else None
    contact_info: str | None = found_email

    if category == "nysc_ppa" and any(k in lower for k in ["request letter", "registry", "registrar", "hr unit", "department", "acceptance"]):
        application_method = "in_person_or_letter"
        how_to_apply_steps = [
            f"Prepare your NYSC call-up/posting letter, statement of result, and updated CV.",
            f"Contact the organization's HR / Registry office{f' ({found_email})' if found_email else ''} or visit the admissions/careers page linked to request a PPA acceptance letter.",
            "Submit the signed PPA request/acceptance letter to your NYSC State Secretariat/LGI.",
        ]
    elif found_email and any(k in lower for k in ["send cv", "email", "mail to", "apply via email", "message", "contact"]):
        application_method = "email_or_contact"
        how_to_apply_steps = [
            f"Send your CV and cover note directly to {found_email} with the role title in the email subject line.",
            "Attach your degree transcript/statement of result (and NYSC/SIWES letter if applicable).",
            "Follow up politely after 5–7 business days if you receive no acknowledgment.",
        ]
    elif any(k in lower for k in ["fsb", "federal scholarship board", "embassy track", "bilateral", "nominat"]):
        application_method = "portal_plus_nomination"
        how_to_apply_steps = [
            "Open the official scholarship portal linked and complete the online application form before the deadline.",
            "Submit the parallel nomination/application via the Nigerian Federal Scholarship Board (FSB) or host Embassy in Abuja.",
            "Upload certified transcripts, passport bio-page, motivation letter, and 2 recommendation letters.",
        ]
    else:
        application_method = "online_portal"
        how_to_apply_steps = [
            "Click the direct opportunity link to open the official application page (not a third-party blog).",
            "Create an applicant account if prompted, fill out the form, and upload your tailored CV/documents.",
            "Save your confirmation receipt or application ID and track your deadline in GradPath.",
        ]

    return OpportunityBase(
        title=title,
        organization=org,
        category=category,
        region_scope=region_scope,
        country=country,
        location=location,
        nigeria_state=sw_state,
        funding_type=funding_type,
        summary=summary,
        apply_url=url or "https://example.org",
        source_name="Link Checker Submission",
        deadline=deadline,
        is_rolling=is_rolling,
        departments=departments,
        cs_subfields=subfields,
        min_cgpa=min_cgpa,
        requires_nysc=requires_nysc,
        allowed_statuses=allowed_statuses,
        requires_english_test=requires_english,
        requires_gre=requires_gre,
        requirements=requirements,
        benefits=benefits,
        application_method=application_method,
        contact_info=contact_info,
        how_to_apply_steps=how_to_apply_steps,
        cs_relevance_score=cs_score,
        trust=trust,
    )


async def extract_with_gemini(raw_text: str, url: str = "") -> OpportunityBase | None:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None

    model = os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip() or "gemini-2.5-flash"
    endpoint = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"

    prompt = f"""
Analyze this opportunity posting for Nigerian students and graduates (all departments) and return ONLY valid JSON:
{{
  "title": "string",
  "organization": "string",
  "category": "graduate_trainee" | "masters_scholarship" | "internship" | "nysc_ppa",
  "region_scope": "nigeria" | "international" | "remote",
  "country": "string",
  "location": "string",
  "nigeria_state": "Lagos" | "Ogun" | "Oyo" | "Osun" | "Ondo" | "Ekiti" | null,
  "funding_type": "string",
  "summary": "2-sentence summary",
  "deadline": "YYYY-MM-DD or null",
  "is_rolling": true | false,
  "departments": ["All Departments" | "Computer Science" | "Engineering" | "Business & Economics" | "Accounting & Finance" | "Medicine & Health Sciences" | "Natural & Physical Sciences" | "Law & Social Sciences" | "Agriculture & Environment" | "Arts & Communication"],
  "cs_subfields": ["Software Engineering", "AI & Machine Learning", "Data Science", "Cybersecurity", "Backend & Cloud", "Web Frontend", "Mobile Development", "Systems & Embedded"],
  "min_cgpa": "first_class" | "second_class_upper" | "second_class_lower" | "third_class" | null,
  "requires_nysc": true | false,
  "allowed_statuses": ["undergraduate_200_300" | "undergraduate_400_siwes" | "final_year" | "fresh_graduate" | "experienced_graduate"],
  "requires_english_test": true | false,
  "requires_gre": true | false,
  "requirements": ["bullet 1", "bullet 2"],
  "benefits": ["benefit 1", "benefit 2"],
  "cs_relevance_score": 0-100
}}

URL: {url or "None"}
TEXT:
{raw_text[:8000]}
"""
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.1},
    }
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(endpoint, json=payload)
            resp.raise_for_status()
            data = resp.json()
            text_out = data["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(text_out)
            parsed["apply_url"] = url or parsed.get("apply_url") or "https://example.org"
            parsed["source_name"] = "Verified Extractor"
            parsed["trust"] = assess_trust(parsed["apply_url"], raw_text).model_dump()
            return OpportunityBase(**parsed)
    except Exception:
        return None


def matches_department(opp_departments: list[str], selected_department: str) -> bool:
    if not selected_department or selected_department.lower() in {"all", "all departments"}:
        return True
    normalized = {d.lower() for d in (opp_departments or [])}
    return "all departments" in normalized or selected_department.lower() in normalized


def evaluate_match(opp: OpportunityBase, profile: StudentProfile) -> tuple[int, list[EligibilityCheckItem]]:
    score = 22
    checks: list[EligibilityCheckItem] = []

    # 1. Department fit (max +25)
    dept_match = matches_department(opp.departments, profile.department)
    if dept_match:
        score += 25
        checks.append(
            EligibilityCheckItem(
                criterion="Department Eligibility",
                status="pass",
                detail=f"Open to {profile.department} ({', '.join(opp.departments[:3])}).",
            )
        )
    else:
        score -= 22
        checks.append(
            EligibilityCheckItem(
                criterion="Department Eligibility",
                status="gap",
                detail=f"Listed for {', '.join(opp.departments[:3])}; your selected department is {profile.department}.",
            )
        )

    # 2. Academic stage fit (max +20)
    if not opp.allowed_statuses or profile.academic_status in opp.allowed_statuses:
        score += 20
        checks.append(
            EligibilityCheckItem(
                criterion="Academic Stage",
                status="pass",
                detail=f"Fits your stage ({STATUS_LABELS[profile.academic_status]}).",
            )
        )
    else:
        allowed_names = ", ".join(STATUS_LABELS[s] for s in opp.allowed_statuses[:3])
        score -= 15
        checks.append(
            EligibilityCheckItem(
                criterion="Academic Stage",
                status="gap",
                detail=f"Targets {allowed_names}; your profile is {STATUS_LABELS[profile.academic_status]}.",
            )
        )

    # 3. CGPA Class (max +14)
    if opp.min_cgpa is None:
        score += 12
        checks.append(
            EligibilityCheckItem(
                criterion="CGPA / Degree Class",
                status="pass",
                detail="No strict minimum CGPA cutoff published — experience and application quality carry strong weight.",
            )
        )
    elif CGPA_RANK[profile.cgpa_band] >= CGPA_RANK[opp.min_cgpa]:
        score += 14
        checks.append(
            EligibilityCheckItem(
                criterion="CGPA / Degree Class",
                status="pass",
                detail=f"Your {CGPA_LABELS[profile.cgpa_band]} meets the {CGPA_LABELS[opp.min_cgpa]} requirement.",
            )
        )
    else:
        score -= 14
        checks.append(
            EligibilityCheckItem(
                criterion="CGPA / Degree Class",
                status="gap",
                detail=f"Requires {CGPA_LABELS[opp.min_cgpa]} (profile: {CGPA_LABELS[profile.cgpa_band]}).",
            )
        )

    # 4. NYSC status (handles both NYSC PPA and NYSC-required schemes)
    if opp.category == "nysc_ppa":
        if profile.nysc_status in ("not_started", "ongoing"):
            score += 12
            checks.append(
                EligibilityCheckItem(
                    criterion="NYSC Deployment Fit",
                    status="pass",
                    detail=f"Ideal for active or prospective NYSC Corps Members ({opp.nigeria_state or 'South West Nigeria'}).",
                )
            )
        else:
            score -= 10
            checks.append(
                EligibilityCheckItem(
                    criterion="NYSC Deployment Fit",
                    status="warning",
                    detail="Designed for active/prospective NYSC Corps Members; your profile shows NYSC completed/exempted.",
                )
            )
    elif opp.requires_nysc:
        if profile.nysc_status in ("completed", "exempted"):
            score += 10
            checks.append(
                EligibilityCheckItem(
                    criterion="NYSC Requirement",
                    status="pass",
                    detail="NYSC discharge/exemption requirement satisfied.",
                )
            )
        elif profile.nysc_status == "ongoing":
            score += 2
            checks.append(
                EligibilityCheckItem(
                    criterion="NYSC Requirement",
                    status="warning",
                    detail="Requires NYSC discharge — confirm if your POP date precedes onboarding.",
                )
            )
        else:
            score -= 14
            checks.append(
                EligibilityCheckItem(
                    criterion="NYSC Requirement",
                    status="gap",
                    detail="Requires NYSC discharge or exemption certificate.",
                )
            )
    else:
        score += 6
        checks.append(
            EligibilityCheckItem(
                criterion="NYSC Requirement",
                status="pass",
                detail="NYSC completion not required to apply.",
            )
        )

    # 5. Standardized tests for international scholarships
    if opp.requires_english_test:
        if profile.has_english_test:
            score += 5
            checks.append(
                EligibilityCheckItem(
                    criterion="English Proficiency (IELTS/TOEFL)",
                    status="pass",
                    detail="English test readiness confirmed.",
                )
            )
        else:
            score -= 5
            checks.append(
                EligibilityCheckItem(
                    criterion="English Proficiency (IELTS/TOEFL)",
                    status="warning",
                    detail="Usually requests IELTS/TOEFL (many universities accept a Nigerian university English MOI letter).",
                )
            )

    if opp.requires_gre and not profile.has_gre:
        score -= 7
        checks.append(
            EligibilityCheckItem(
                criterion="GRE Test",
                status="warning",
                detail="GRE score requested — check whether waivers or vouchers apply.",
            )
        )

    # 6. Region & South West state preference
    if opp.nigeria_state in SOUTH_WEST_STATES and profile.preferred_sw_state not in ("all", ""):
        if opp.nigeria_state.lower() == profile.preferred_sw_state.lower():
            score += 8
            checks.append(
                EligibilityCheckItem(
                    criterion="South West State Preference",
                    status="pass",
                    detail=f"Located in your preferred South West state ({opp.nigeria_state}).",
                )
            )
    elif profile.target_region != "all":
        if opp.region_scope == profile.target_region:
            score += 6
        elif profile.target_region == "international" and opp.region_scope == "remote":
            score += 3
        else:
            score -= 5

    final_score = max(12, min(99, score))
    return final_score, checks
