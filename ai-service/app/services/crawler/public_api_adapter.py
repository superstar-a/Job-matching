import html
import json
import re
import unicodedata
from collections.abc import Callable
from typing import Any, Literal

import httpx

from app.services.crawler.base import BaseJobCrawler, NormalizedJob
from app.services.crawler.html_adapter import HtmlJobBoardAdapter
from app.services.nlp_service import extract_skills_from_text

HTML_TAG_RE = re.compile(r"<[^>]+>")
WHITESPACE_RE = re.compile(r"\s+")
COMPANY_BRACKET_HIRING_RE = re.compile(r"^\[([^\]]+?)\s+HIRING\]", re.IGNORECASE)
COMPANY_BEFORE_TUYEN_RE = re.compile(
    r"^(?:\[[^\]]+\]\s*)?(.+?)\s+(?:tuyển dụng|hiring)\b",
    re.IGNORECASE,
)


def strip_html(raw: str) -> str:
    text = HTML_TAG_RE.sub(" ", raw or "")
    return WHITESPACE_RE.sub(" ", text).strip()


def normalize_vi_text(raw: str) -> str:
    """Normalizes decomposed Vietnamese Unicode (NFD) and HTML entities to clean NFC text."""
    return WHITESPACE_RE.sub(" ", unicodedata.normalize("NFC", html.unescape(raw or ""))).strip()


def extract_uit_company_name(title: str) -> str:
    clean = normalize_vi_text(title)
    hiring_match = COMPANY_BRACKET_HIRING_RE.search(clean)
    if hiring_match:
        return hiring_match.group(1).strip()[:140]
    tuyen_match = COMPANY_BEFORE_TUYEN_RE.search(clean)
    if tuyen_match:
        candidate = tuyen_match.group(1).strip(" -|[]")
        if 2 <= len(candidate) <= 80:
            return candidate
    return "UIT Career Partner"


def parse_uit_forum_payload(
    data: dict[str, Any],
    limit: int = 20,
    detail_fetcher: Callable[[int], str] | None = None,
) -> list[NormalizedJob]:
    """Converts UIT Discourse Forum tag JSON payload into NormalizedJob records + NLP skills."""
    topics = data.get("topic_list", {}).get("topics", [])
    results: list[NormalizedJob] = []
    seen: set[str] = set()

    for item in topics:
        if len(results) >= limit:
            break
        topic_id_raw = item.get("id")
        if topic_id_raw is None:
            continue
        topic_id = int(topic_id_raw)
        ext_id = f"uit-forum-{topic_id}"
        title = normalize_vi_text(str(item.get("title", "")))
        if not title or ext_id in seen:
            continue
        seen.add(ext_id)

        slug = str(item.get("slug", "topic")).strip() or "topic"
        raw_tags = item.get("tags", [])
        tag_names: list[str] = []
        for t in raw_tags:
            if isinstance(t, dict) and t.get("name"):
                tag_names.append(normalize_vi_text(str(t["name"])))
            elif isinstance(t, str) and t.strip():
                tag_names.append(normalize_vi_text(t))

        body_text = ""
        if detail_fetcher is not None:
            body_text = normalize_vi_text(strip_html(detail_fetcher(topic_id)))
        if not body_text:
            body_text = normalize_vi_text(strip_html(str(item.get("excerpt", ""))))

        clean_desc = (body_text or title)[:2000]
        nlp_skills = [
            s.name for s in extract_skills_from_text(f"{title} {clean_desc} {' '.join(tag_names)}")
        ]
        company_name = extract_uit_company_name(title)
        lower_text = f"{title} {clean_desc}".lower()
        work_mode: Literal["ONSITE", "HYBRID", "REMOTE"] = (
            "REMOTE" if "remote" in lower_text else "HYBRID" if "hybrid" in lower_text else "ONSITE"
        )
        location = "Hà Nội" if "hà nội" in lower_text else "TP. Hồ Chí Minh"

        results.append(
            NormalizedJob(
                external_id=ext_id,
                source_name="uit-forum",
                source_url=f"https://forum.uit.edu.vn/t/{slug}/{topic_id}",
                title=title[:190],
                company_name=company_name[:140],
                location=location,
                work_mode=work_mode,
                currency="VND",
                min_years_exp=0,
                description=clean_desc,
                requirements=clean_desc[:600],
                required_skills=nlp_skills[:6],
                preferred_skills=nlp_skills[6:10],
            )
        )

    return results


def parse_fit_hcmus_payload(
    data: dict[str, Any],
    limit: int = 20,
    detail_fetcher: Callable[[str], str] | None = None,
) -> list[NormalizedJob]:
    """Converts FIT HCMUS (tabid=265) getPosts JSON payload into NormalizedJob records."""
    results_obj = data.get("Results")
    posts = results_obj.get("Posts", []) if isinstance(results_obj, dict) else []
    results: list[NormalizedJob] = []
    seen: set[str] = set()

    for item in posts:
        if len(results) >= limit:
            break
        post_id = str(item.get("PostID", "")).strip()
        title = normalize_vi_text(str(item.get("PostTitle", "")))
        details_url = str(item.get("PostDetailsUrl", "")).strip()
        if not post_id or not title:
            continue
        ext_id = f"fit-hcmus-{post_id}"
        if ext_id in seen:
            continue
        seen.add(ext_id)

        full_url = (
            details_url
            if details_url.startswith("http")
            else f"https://www.fit.hcmus.edu.vn{details_url}"
            if details_url
            else "https://www.fit.hcmus.edu.vn/vn/Default.aspx?tabid=265"
        )
        body_text = ""
        if detail_fetcher is not None and details_url:
            body_text = normalize_vi_text(strip_html(detail_fetcher(full_url)))

        clean_desc = (body_text or title)[:2000]
        nlp_skills = [s.name for s in extract_skills_from_text(f"{title} {clean_desc}")]
        company_name = extract_uit_company_name(title)
        if company_name == "UIT Career Partner":
            company_name = "FIT HCMUS Partner"

        lower_text = f"{title} {clean_desc}".lower()
        work_mode: Literal["ONSITE", "HYBRID", "REMOTE"] = (
            "REMOTE" if "remote" in lower_text else "HYBRID" if "hybrid" in lower_text else "ONSITE"
        )
        location = "Hà Nội" if "hà nội" in lower_text else "TP. Hồ Chí Minh"

        results.append(
            NormalizedJob(
                external_id=ext_id,
                source_name="fit-hcmus",
                source_url=full_url,
                title=title[:190],
                company_name=company_name[:140],
                location=location,
                work_mode=work_mode,
                currency="VND",
                min_years_exp=0,
                description=clean_desc,
                requirements=clean_desc[:600],
                required_skills=nlp_skills[:6],
                preferred_skills=nlp_skills[6:10],
            )
        )

    return results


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
    """Fetches real IT jobs from public job board APIs (Remotive / Arbeitnow / UIT / FIT HCMUS)."""

    ENDPOINTS: dict[str, str] = {
        "remotive": "https://remotive.com/api/remote-jobs?category=software-dev",
        "arbeitnow": "https://www.arbeitnow.com/api/job-board-api",
        "uit-forum": "https://forum.uit.edu.vn/tag/internship/4355.json",
        "fit-hcmus": "https://www.fit.hcmus.edu.vn/vn/Default.aspx?tabid=265",
    }

    def __init__(
        self,
        source_name: Literal["remotive", "arbeitnow", "uit-forum", "fit-hcmus"] = "remotive",
    ) -> None:
        self.source_name = source_name

    def parse_html(self, html_content: str) -> list[NormalizedJob]:
        return HtmlJobBoardAdapter(source_name=self.source_name).parse_html(html_content)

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
                if self.source_name == "fit-hcmus":
                    post_payload = json.dumps(
                        {"CategoryId": 9, "PageSize": safe_limit, "PageIndex": 1, "Keyword": ""}
                    )
                    response = client.post(
                        url,
                        data={"action": "getPosts", "data": post_payload},
                        headers={
                            "X-OFFICIAL-REQUEST": "TRUE",
                            "X-Requested-With": "XMLHttpRequest",
                            "Referer": url,
                        },
                    )
                    response.raise_for_status()
                    raw_json = response.text.split('<div class="Đối tác_footer"')[0].strip()
                    payload = json.loads(raw_json)

                    def fetch_fit_detail(detail_url: str) -> str:
                        try:
                            detail = client.get(detail_url, timeout=8.0)
                            detail.raise_for_status()
                            body_match = re.search(
                                r'id="dnn_ctr\d+_ModuleContent"[^>]*>(.*?)<!-- End_Module',
                                detail.text,
                                re.IGNORECASE | re.DOTALL,
                            )
                            return body_match.group(1) if body_match else ""
                        except Exception:
                            return ""

                    return parse_fit_hcmus_payload(
                        payload, limit=safe_limit, detail_fetcher=fetch_fit_detail
                    )

                response = client.get(url)
                response.raise_for_status()
                payload = response.json()

                if self.source_name == "uit-forum":

                    def fetch_topic_body(topic_id: int) -> str:
                        try:
                            detail = client.get(
                                f"https://forum.uit.edu.vn/t/{topic_id}.json",
                                timeout=8.0,
                            )
                            detail.raise_for_status()
                            posts = detail.json().get("post_stream", {}).get("posts", [])
                            return str(posts[0].get("cooked", "")) if posts else ""
                        except Exception:
                            return ""

                    return parse_uit_forum_payload(
                        payload, limit=safe_limit, detail_fetcher=fetch_topic_body
                    )
        except Exception:
            # Graceful fallback when running offline so local dev never breaks
            return HtmlJobBoardAdapter(source_name=self.source_name).scrape(limit=safe_limit)

        if self.source_name == "remotive":
            return parse_remotive_payload(payload, limit=safe_limit)
        return parse_arbeitnow_payload(payload, limit=safe_limit)
