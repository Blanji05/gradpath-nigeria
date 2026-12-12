from __future__ import annotations

import xml.etree.ElementTree as ET

import httpx
from bs4 import BeautifulSoup

from database import save_opportunity
from intelligence import extract_with_python_nlp
from models import OpportunityBase, SyncResponse

LIVE_FEEDS = [
    ("Remotive Worldwide Remote Jobs API", "remotive"),
    ("Arbeitnow Europe & Germany Tech/Graduate API", "arbeitnow"),
    ("Jobicy Worldwide Remote Careers API", "jobicy"),
    ("Opportunity Desk Global Scholarships RSS", "rss_od_scholarships"),
    ("Opportunity Desk Global Fellowships & Internships RSS", "rss_od_fellowships"),
    ("Scholars4Dev Worldwide Master's Scholarships RSS", "rss_scholars4dev"),
    ("AfterSchoolAfrica Global Scholarships RSS", "rss_afterschoolafrica"),
]

RSS_URLS = {
    "rss_od_scholarships": ("https://opportunitydesk.org/category/scholarships/feed/", "Opportunity Desk Scholarships"),
    "rss_od_fellowships": ("https://opportunitydesk.org/category/fellowships/feed/", "Opportunity Desk Fellowships"),
    "rss_scholars4dev": ("https://www.scholars4dev.com/feed/", "Scholars4Dev Worldwide"),
    "rss_afterschoolafrica": ("https://www.afterschoolafrica.com/feed/", "AfterSchoolAfrica Global"),
}


async def _fetch_remotive(client: httpx.AsyncClient) -> list[OpportunityBase]:
    items: list[OpportunityBase] = []
    resp = await client.get("https://remotive.com/api/remote-jobs", params={"limit": 45})
    resp.raise_for_status()
    jobs = resp.json().get("jobs", [])
    for job in jobs:
        title = job.get("title", "")
        lower_title = title.lower()
        if not any(
            k in lower_title
            for k in ["intern", "junior", "graduate", "entry", "trainee", "associate", "fellow", "analyst", "coordinator"]
        ):
            continue
        desc_text = BeautifulSoup(job.get("description", ""), "html.parser").get_text(" ")
        loc_req = job.get("candidate_required_location") or "Worldwide"
        raw = f"{title} at {job.get('company_name', '')}. Category: {job.get('category', '')}. Location: {loc_req}. {desc_text[:1600]}"
        opp = extract_with_python_nlp(raw, url=job.get("url", ""), page_title=title)
        opp.organization = job.get("company_name") or opp.organization
        opp.region_scope = "remote"
        opp.country = loc_req
        opp.location = f"Remote ({loc_req})"
        opp.source_name = "Remotive Global API"
        opp.is_rolling = True
        items.append(opp)
    return items[:12]


async def _fetch_arbeitnow(client: httpx.AsyncClient) -> list[OpportunityBase]:
    items: list[OpportunityBase] = []
    resp = await client.get("https://www.arbeitnow.com/api/job-board-api")
    resp.raise_for_status()
    jobs = resp.json().get("data", [])[:50]
    for job in jobs:
        title = job.get("title", "")
        lower_title = title.lower()
        if not any(
            k in lower_title
            for k in ["intern", "working student", "werkstudent", "graduate", "junior", "trainee", "entry", "praktikum"]
        ):
            continue
        desc_text = BeautifulSoup(job.get("description", ""), "html.parser").get_text(" ")
        raw = f"{title} at {job.get('company_name', '')}. {job.get('location', 'Europe')}. {desc_text[:1500]}"
        opp = extract_with_python_nlp(raw, url=job.get("url", ""), page_title=title)
        opp.organization = job.get("company_name") or opp.organization
        opp.region_scope = "remote" if job.get("remote") else "international"
        opp.location = job.get("location") or "Germany / Europe"
        opp.country = "Germany / Europe"
        opp.source_name = "Arbeitnow Europe API"
        items.append(opp)
    return items[:10]


async def _fetch_jobicy(client: httpx.AsyncClient) -> list[OpportunityBase]:
    items: list[OpportunityBase] = []
    resp = await client.get("https://jobicy.com/api/v2/remote-jobs", params={"count": 30})
    resp.raise_for_status()
    jobs = resp.json().get("jobs", [])
    for job in jobs:
        title = job.get("jobTitle", "")
        level = (job.get("jobLevel") or "").lower()
        lower_title = title.lower()
        if not (
            any(k in level for k in ["intern", "junior", "entry", "graduate"])
            or any(k in lower_title for k in ["intern", "junior", "graduate", "entry", "trainee", "associate", "analyst"])
        ):
            continue
        org = job.get("companyName") or "Global Employer"
        geo = job.get("jobGeo") or "Worldwide"
        apply_url = job.get("url") or ""
        desc_text = BeautifulSoup(job.get("jobExcerpt") or job.get("jobDescription") or "", "html.parser").get_text(" ")
        raw = f"{title} at {org}. Location: {geo}. Level: {level}. {desc_text[:1500]}"
        opp = extract_with_python_nlp(raw, url=apply_url, page_title=title)
        opp.organization = org
        opp.region_scope = "remote"
        opp.location = f"Remote ({geo})"
        opp.country = geo
        opp.source_name = "Jobicy Worldwide API"
        opp.is_rolling = True
        items.append(opp)
    return items[:10]


async def _fetch_rss(client: httpx.AsyncClient, feed_key: str) -> list[OpportunityBase]:
    url, source_label = RSS_URLS[feed_key]
    items: list[OpportunityBase] = []
    resp = await client.get(url)
    resp.raise_for_status()
    root = ET.fromstring(resp.text)
    entries = root.findall(".//item") or root.findall(".//{http://www.w3.org/2005/Atom}entry")

    for entry in entries[:20]:
        title = (
            entry.findtext("title")
            or entry.findtext("{http://www.w3.org/2005/Atom}title")
            or ""
        ).strip()
        link = (entry.findtext("link") or "").strip()
        if not link:
            atom_link = entry.find("{http://www.w3.org/2005/Atom}link")
            if atom_link is not None:
                link = (atom_link.attrib.get("href") or "").strip()
        desc_html = (
            entry.findtext("description")
            or entry.findtext("{http://www.w3.org/2005/Atom}summary")
            or ""
        )
        desc_text = BeautifulSoup(desc_html, "html.parser").get_text(" ")
        combined = f"{title}. {desc_text}"
        lower = combined.lower()
        if not any(
            k in lower
            for k in [
                "scholarship",
                "master",
                "msc",
                "postgraduate",
                "fellowship",
                "intern",
                "graduate",
                "trainee",
                "nysc",
                "fully funded",
            ]
        ):
            continue
        opp = extract_with_python_nlp(combined, url=link, page_title=title)
        opp.source_name = source_label
        items.append(opp)
    return items[:10]


async def sync_live_opportunities() -> SyncResponse:
    added = 0
    skipped = 0
    checked: list[str] = []
    errors: list[str] = []

    headers = {"User-Agent": "GradPathWorldwideBot/2.0 (+https://gradpath.app)"}
    async with httpx.AsyncClient(timeout=15.0, follow_redirects=True, headers=headers) as client:
        for label, key in LIVE_FEEDS:
            checked.append(label)
            try:
                if key == "remotive":
                    fetched = await _fetch_remotive(client)
                elif key == "arbeitnow":
                    fetched = await _fetch_arbeitnow(client)
                elif key == "jobicy":
                    fetched = await _fetch_jobicy(client)
                else:
                    fetched = await _fetch_rss(client, key)

                for opp in fetched:
                    _, created = save_opportunity(opp)
                    if created:
                        added += 1
                    else:
                        skipped += 1
            except Exception as exc:
                errors.append(f"{label}: {type(exc).__name__}")

    return SyncResponse(
        added_count=added,
        skipped_duplicates=skipped,
        sources_checked=checked,
        errors=errors,
    )
