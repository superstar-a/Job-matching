import re
from typing import Any, Literal

import httpx

from app.services.crawler.base import BaseJobCrawler, NormalizedJob
from app.services.crawler.html_adapter import HtmlJobBoardAdapter
from app.services.nlp_service import extract_skills_from_text

HTML_TAG_RE = re.compile(r"<[^>]+>")
WHITESPACE_RE = re.compile(r"\s+")


def strip_html(raw: str) -> str:
    text = HTML_TAG_RE.sub(" ", raw or "")
    return WHITESPACE_RE.sub(" ", text).strip()


def parse_remotive_payload(data: dict[str, Any], limit: int = 20) -> list[NormalizedJob]:
    """Converts Remotive Public API JSON payload into NormalizedJob records + NLP skills."""
    jobs_raw = data.get("jobs", [])
    results: list[NormalizedJob] = []
    seen: set[str] = set()

    for item in jobs_raw:
        if len(results) >= limit:
            break
        ext_id = str(item.get("id", "")).strip()
        title = str(item.get("title", "")).strip()
        company = str(item.get("company_name", "")).strip()
        if not ext_id or not title or not company or ext_id in seen:
            continue
        seen.add(ext_id)

        clean_desc = strip_html(str(item.get("description", "")))[:2000]
        tags = [str(t).strip() for t in item.get("tags", []) if str(t).strip()]
        nlp_skills = [
            s.name for s in extract_skills_from_text(f"{title} {clean_desc} {' '.join(tags)}")
        ]
        required = nlp_skills[:6]
        preferred = nlp_skills[6:10]

        location = str(item.get("candidate_required_location", "")).strip() or "Worldwide (Remote)"
        results.append(
            NormalizedJob(
                external_id=f"remotive-{ext_id}",
                source_name="remotive",
                source_url=str(item.get("url", "")).strip() or None,
                title=title[:190],
                company_name=company[:140],
                location=location[:140],
                work_mode="REMOTE",
                currency="USD",
                min_years_exp=0,
                description=clean_desc or title,
                requirements=clean_desc[:600] or title,
                required_skills=required,
                preferred_skills=preferred,
            )
        )

    return results


def parse_arbeitnow_payload(data: dict[str, Any], limit: int = 20) -> list[NormalizedJob]:
    """Converts Arbeitnow Public API JSON payload into NormalizedJob records + NLP skills."""
    jobs_raw = data.get("data", [])
    results: list[NormalizedJob] = []
    seen: set[str] = set()

    for item in jobs_raw:
        if len(results) >= limit:
            break
        slug = str(item.get("slug", "")).strip()
        title = str(item.get("title", "")).strip()
        company = str(item.get("company_name", "")).strip()
        if not slug or not title or not company or slug in seen:
            continue
        seen.add(slug)

        clean_desc = strip_html(str(item.get("description", "")))[:2000]
        tags = [str(t).strip() for t in item.get("tags", []) if str(t).strip()]
        nlp_skills = [
            s.name for s in extract_skills_from_text(f"{title} {clean_desc} {' '.join(tags)}")
        ]

        is_remote = bool(item.get("remote", False))
        work_mode: Literal["ONSITE", "HYBRID", "REMOTE"] = "REMOTE" if is_remote else "ONSITE"
        location = str(item.get("location", "")).strip() or "Europe / Remote"

        results.append(
            NormalizedJob(
                external_id=f"arbeitnow-{slug[:80]}",
                source_name="arbeitnow",
                source_url=str(item.get("url", "")).strip() or None,
                title=title[:190],
                company_name=company[:140],
                location=location[:140],
                work_mode=work_mode,
                currency="EUR",
                min_years_exp=0,
                description=clean_desc or title,
                requirements=clean_desc[:600] or title,
                required_skills=nlp_skills[:6],
                preferred_skills=nlp_skills[6:10],
            )
        )

    return results


class PublicJobApiAdapter(BaseJobCrawler):
    """Fetches real IT jobs from public, legal job board APIs (Remotive / Arbeitnow)."""

    ENDPOINTS: dict[str, str] = {
        "remotive": "https://remotive.com/api/remote-jobs?category=software-dev",
        "arbeitnow": "https://www.arbeitnow.com/api/job-board-api",
    }

    def __init__(self, source_name: Literal["remotive", "arbeitnow"] = "remotive") -> None:
        self.source_name = source_name

    def parse_html(self, html: str) -> list[NormalizedJob]:
        return HtmlJobBoardAdapter(source_name=self.source_name).parse_html(html)

    def scrape(self, html_override: str | None = None, limit: int = 20) -> list[NormalizedJob]:
        safe_limit = max(1, min(limit, 50))
        if html_override is not None:
            return self.parse_html(html_override)[:safe_limit]

        url = self.ENDPOINTS[self.source_name]
        try:
            with httpx.Client(
                timeout=15.0,
                headers={"User-Agent": "JobMatchingV2-AcademicCrawler/2.0"},
                follow_redirects=True,
            ) as client:
                response = client.get(url)
                response.raise_for_status()
                payload = response.json()
        except Exception:
            # Graceful fallback when running offline so local dev never breaks
            return HtmlJobBoardAdapter(source_name=self.source_name).scrape(limit=safe_limit)

        if self.source_name == "remotive":
            return parse_remotive_payload(payload, limit=safe_limit)
        return parse_arbeitnow_payload(payload, limit=safe_limit)
