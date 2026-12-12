from __future__ import annotations

import os
import smtplib
import uuid
from datetime import datetime, timezone
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import httpx

from models import AlertLog, AlertSettings, OpportunityRecord, StudentProfile


def is_smtp_configured() -> bool:
    return bool(os.getenv("SMTP_HOST", "").strip() and os.getenv("SMTP_USER", "").strip() and os.getenv("SMTP_PASSWORD", "").strip())


def is_telegram_configured(settings: AlertSettings) -> bool:
    token = (settings.telegram_bot_token or os.getenv("TELEGRAM_BOT_TOKEN", "")).strip()
    return bool(token and settings.telegram_chat_id.strip())


def _category_label(cat: str) -> str:
    return {
        "graduate_trainee": "Graduate Trainee",
        "masters_scholarship": "Master's Scholarship",
        "internship": "Internship / SIWES",
        "nysc_ppa": "NYSC PPA (South West)",
    }.get(cat, cat)


def build_digest_content(
    profile: StudentProfile,
    opportunities: list[OpportunityRecord],
    mode: str = "digest",
) -> tuple[str, str, str]:
    dept = profile.department
    top_items = opportunities[:6]

    if mode == "test":
        subject = f"GradPath Alert Test — {dept} Opportunities"
        plain_lines = [
            f"Hello {profile.full_name},",
            "",
            f"Your GradPath alert channel is active for the {dept} department.",
            f"Currently tracking {len(opportunities)} matching openings (Scholarships, Graduate Trainees, Internships & South West NYSC PPA).",
        ]
    else:
        subject = f"GradPath {dept} Digest: {len(top_items)} Top Matching Opportunities"
        plain_lines = [
            f"Hello {profile.full_name},",
            "",
            f"Here are your top {len(top_items)} matching opportunities for {dept}:",
            "",
        ]

    html_items = []
    for idx, opp in enumerate(top_items, start=1):
        deadline_str = opp.deadline if opp.deadline and not opp.is_rolling else "Rolling"
        plain_lines.append(
            f"{idx}. [{_category_label(opp.category)}] {opp.title} — {opp.organization}\n"
            f"   Location: {opp.location} | Match: {opp.match_score or 80}% | Deadline: {deadline_str}\n"
            f"   Apply: {opp.apply_url}"
        )
        html_items.append(
            f"<li style='margin-bottom:12px;'>"
            f"<strong>{opp.title}</strong> ({opp.organization})<br/>"
            f"<span style='color:#4b5563;font-size:13px;'>{_category_label(opp.category)} • {opp.location} • Match: {opp.match_score or 80}% • Deadline: {deadline_str}</span><br/>"
            f"<a href='{opp.apply_url}' style='color:#0f5132;'>Open official portal</a>"
            f"</li>"
        )

    plain_text = "\n".join(plain_lines)
    html_body = (
        "<div style='font-family:system-ui,-apple-system,sans-serif;max-width:620px;color:#111827;'>"
        f"<h2 style='margin-bottom:8px;color:#0f5132;'>{subject}</h2>"
        f"<p style='color:#4b5563;'>Department: <strong>{dept}</strong></p>"
        f"<ol style='padding-left:18px;'>{''.join(html_items)}</ol>"
        "<p style='font-size:12px;color:#6b7280;margin-top:20px;'>Sent by GradPath Opportunity Directory. Always verify deadlines on the official portal.</p>"
        "</div>"
    )
    return subject, plain_text, html_body


def send_email_alert(
    settings: AlertSettings,
    profile: StudentProfile,
    opportunities: list[OpportunityRecord],
    mode: str = "digest",
) -> AlertLog:
    now = datetime.now(timezone.utc).isoformat()
    log_id = f"alert-{uuid.uuid4().hex[:8]}"
    recipient = settings.email_address.strip()
    subject, plain_text, html_body = build_digest_content(profile, opportunities, mode=mode)

    if not recipient or "@" not in recipient:
        return AlertLog(
            id=log_id,
            channel="email",
            recipient=recipient or "(missing email)",
            subject=subject,
            status="failed",
            detail="Enter a valid recipient email address before sending an alert.",
            preview_text=plain_text,
            opportunities_count=min(len(opportunities), 6),
            created_at=now,
        )

    if not is_smtp_configured():
        return AlertLog(
            id=log_id,
            channel="email",
            recipient=recipient,
            subject=subject,
            status="simulated",
            detail="Email digest generated and logged. Add SMTP_HOST, SMTP_USER, and SMTP_PASSWORD in backend/.env to deliver real emails.",
            preview_text=plain_text,
            opportunities_count=min(len(opportunities), 6),
            created_at=now,
        )

    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com").strip()
    smtp_port = int(os.getenv("SMTP_PORT", "587").strip() or "587")
    smtp_user = os.getenv("SMTP_USER", "").strip()
    smtp_password = os.getenv("SMTP_PASSWORD", "").strip()
    smtp_from = os.getenv("SMTP_FROM", "").strip() or smtp_user

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = smtp_from
    msg["To"] = recipient
    msg.attach(MIMEText(plain_text, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    try:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=12) as server:
            server.starttls()
            server.login(smtp_user, smtp_password)
            server.sendmail(smtp_from, [recipient], msg.as_string())
        return AlertLog(
            id=log_id,
            channel="email",
            recipient=recipient,
            subject=subject,
            status="sent",
            detail=f"Delivered via SMTP ({smtp_host}) to {recipient}.",
            preview_text=plain_text,
            opportunities_count=min(len(opportunities), 6),
            created_at=now,
        )
    except Exception as exc:
        return AlertLog(
            id=log_id,
            channel="email",
            recipient=recipient,
            subject=subject,
            status="failed",
            detail=f"SMTP delivery failed: {type(exc).__name__} ({exc})",
            preview_text=plain_text,
            opportunities_count=min(len(opportunities), 6),
            created_at=now,
        )


async def send_telegram_alert(
    settings: AlertSettings,
    profile: StudentProfile,
    opportunities: list[OpportunityRecord],
    mode: str = "digest",
) -> AlertLog:
    now = datetime.now(timezone.utc).isoformat()
    log_id = f"alert-{uuid.uuid4().hex[:8]}"
    chat_id = settings.telegram_chat_id.strip()
    bot_token = (settings.telegram_bot_token or os.getenv("TELEGRAM_BOT_TOKEN", "")).strip()
    subject, plain_text, _ = build_digest_content(profile, opportunities, mode=mode)

    telegram_text = f"*{subject}*\n\n{plain_text}"[:3900]

    if not chat_id:
        return AlertLog(
            id=log_id,
            channel="telegram",
            recipient="(missing chat ID)",
            subject=subject,
            status="failed",
            detail="Enter your Telegram Chat ID (e.g., from @userinfobot) to send Telegram alerts.",
            preview_text=plain_text,
            opportunities_count=min(len(opportunities), 6),
            created_at=now,
        )

    if not bot_token:
        return AlertLog(
            id=log_id,
            channel="telegram",
            recipient=chat_id,
            subject=subject,
            status="simulated",
            detail="Telegram message generated and logged. Add a Bot Token (from @BotFather) in Alert Settings or backend/.env to deliver live Telegram messages.",
            preview_text=plain_text,
            opportunities_count=min(len(opportunities), 6),
            created_at=now,
        )

    api_url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.post(
                api_url,
                json={
                    "chat_id": chat_id,
                    "text": telegram_text,
                    "parse_mode": "Markdown",
                    "disable_web_page_preview": True,
                },
            )
            data = resp.json()
            if resp.status_code == 200 and data.get("ok"):
                return AlertLog(
                    id=log_id,
                    channel="telegram",
                    recipient=chat_id,
                    subject=subject,
                    status="sent",
                    detail=f"Delivered to Telegram Chat ID {chat_id}.",
                    preview_text=plain_text,
                    opportunities_count=min(len(opportunities), 6),
                    created_at=now,
                )
            err_desc = data.get("description") or f"HTTP {resp.status_code}"
            return AlertLog(
                id=log_id,
                channel="telegram",
                recipient=chat_id,
                subject=subject,
                status="failed",
                detail=f"Telegram API rejected request: {err_desc}",
                preview_text=plain_text,
                opportunities_count=min(len(opportunities), 6),
                created_at=now,
            )
    except Exception as exc:
        return AlertLog(
            id=log_id,
            channel="telegram",
            recipient=chat_id,
            subject=subject,
            status="failed",
            detail=f"Telegram delivery error: {type(exc).__name__} ({exc})",
            preview_text=plain_text,
            opportunities_count=min(len(opportunities), 6),
            created_at=now,
        )
