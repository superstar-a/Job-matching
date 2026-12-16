from html.parser import HTMLParser
from pathlib import Path
from typing import Literal

from app.services.crawler.base import BaseJobCrawler, NormalizedJob

VALID_WORK_MODES: set[str] = {"ONSITE", "HYBRID", "REMOTE"}


def _split_csv(value: str | None) -> list[str]:
    if not value:
        return []
    return [item.strip() for item in value.split(",") if item.strip()]


def _parse_int(value: str | None) -> int | None:
    if not value:
        return None
    try:
        return int(value.strip())
    except ValueError:
        return None


class _JobCardHTMLParser(HTMLParser):
    """Lightweight, zero-dependency HTML parser for structured job cards."""

    def __init__(self, source_name: str) -> None:
        super().__init__()
        self.source_name = source_name
        self.jobs: list[NormalizedJob] = []
        self._current_attrs: dict[str, str] | None = None
        self._current_field: str | None = None
        self._buffers: dict[str, list[str]] = {}

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = {k: (v or "") for k, v in attrs}
        classes = set(attr_map.get("class", "").split())

        if tag == "article" and "job-card" in classes:
            self._current_attrs = attr_map
            self._buffers = {"title": [], "desc": [], "req": []}
            return

        if self._current_attrs is not None:
            if "job-title" in classes:
                self._current_field = "title"
            elif "job-desc" in classes:
                self._current_field = "desc"
            elif "job-req" in classes:
                self._current_field = "req"

    def handle_data(self, data: str) -> None:
        if self._current_attrs is not None and self._current_field is not None:
            self._buffers[self._current_field].append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag in {"h2", "h3", "p", "div"} and self._current_field is not None:
            self._current_field = None
            return

        if tag == "article" and self._current_attrs is not None:
            attrs = self._current_attrs
            external_id = attrs.get("data-external-id", "").strip()
            title = "".join(self._buffers["title"]).strip()
            company = attrs.get("data-company", "").strip()

            if external_id and title and company:
                raw_mode = attrs.get("data-work-mode", "ONSITE").strip().upper()
                work_mode: Literal["ONSITE", "HYBRID", "REMOTE"] = (
                    raw_mode if raw_mode in VALID_WORK_MODES else "ONSITE"  # type: ignore[assignment]
                )
                self.jobs.append(
                    NormalizedJob(
                        external_id=external_id,
                        source_name=self.source_name,
                        source_url=attrs.get("data-url") or None,
                        title=title,
                        company_name=company,
                        location=attrs.get("data-location", "Việt Nam").strip() or "Việt Nam",
                        work_mode=work_mode,
                        salary_min=_parse_int(attrs.get("data-salary-min")),
                        salary_max=_parse_int(attrs.get("data-salary-max")),
                        min_years_exp=_parse_int(attrs.get("data-min-exp")) or 0,
                        description="".join(self._buffers["desc"]).strip() or title,
                        requirements="".join(self._buffers["req"]).strip() or title,
                        required_skills=_split_csv(attrs.get("data-req-skills")),
                        preferred_skills=_split_csv(attrs.get("data-pref-skills")),
                    )
                )

            self._current_attrs = None
            self._current_field = None
            self._buffers = {}


class HtmlJobBoardAdapter(BaseJobCrawler):
    """Pluggable adapter that parses job listings from local sample feed or supplied HTML."""

    def __init__(self, source_name: str = "vn-jobboard") -> None:
        self.source_name = source_name
        self.fixture_path = Path(__file__).resolve().parent / "sample_jobs.html"

    def parse_html(self, html: str) -> list[NormalizedJob]:
        parser = _JobCardHTMLParser(source_name=self.source_name)
        parser.feed(html)
        # Deduplicate by external_id while preserving order
        seen: set[str] = set()
        unique_jobs: list[NormalizedJob] = []
        for job in parser.jobs:
            if job.external_id not in seen:
                seen.add(job.external_id)
                unique_jobs.append(job)
        return unique_jobs

    def scrape(self, html_override: str | None = None, limit: int = 20) -> list[NormalizedJob]:
        raw_html = (
            html_override
            if html_override is not None
            else self.fixture_path.read_text(encoding="utf-8")
        )
        return self.parse_html(raw_html)[: max(1, min(limit, 100))]
