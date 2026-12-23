from abc import ABC, abstractmethod
from typing import Literal

from pydantic import BaseModel, Field


class NormalizedJob(BaseModel):
    external_id: str
    source_name: str
    source_url: str | None = None
    title: str
    company_name: str
    location: str
    work_mode: Literal["ONSITE", "HYBRID", "REMOTE"] = "ONSITE"
    salary_min: int | None = None
    salary_max: int | None = None
    currency: str = "VND"
    min_years_exp: int = 0
    description: str
    requirements: str
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    expires_at: str | None = None


class BaseJobCrawler(ABC):
    """Strategy interface for pluggable job-board crawlers."""

    source_name: str

    @abstractmethod
    def parse_html(self, html: str) -> list[NormalizedJob]:
        """Pure HTML parser — deterministic and unit-testable without network calls."""

    @abstractmethod
    def scrape(self, html_override: str | None = None, limit: int = 20) -> list[NormalizedJob]:
        """Collects normalized jobs from local fixture or HTML input."""
