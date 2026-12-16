import re
from dataclasses import dataclass

# Canonical skill name -> aliases/synonyms for bilingual EN/VI CV extraction
SKILL_TAXONOMY: dict[str, list[str]] = {
    "TypeScript": ["typescript", "ts"],
    "JavaScript": ["javascript", "js", "es6"],
    "Python": ["python", "py"],
    "Java": ["java"],
    "Go": ["golang", "go lang"],
    "Rust": ["rust", "rustlang"],
    "SQL": ["sql"],
    "React": ["react", "reactjs", "react.js"],
    "Next.js": ["next.js", "nextjs"],
    "Vue.js": ["vue.js", "vuejs", "vue"],
    "NestJS": ["nestjs", "nest.js"],
    "Node.js": ["node.js", "nodejs"],
    "Express.js": ["express.js", "expressjs"],
    "FastAPI": ["fastapi", "fast api"],
    "Django": ["django"],
    "Spring Boot": ["spring boot", "springboot"],
    "Flutter": ["flutter", "dart"],
    "PostgreSQL": ["postgresql", "postgres", "psql"],
    "MySQL": ["mysql"],
    "MongoDB": ["mongodb", "mongo"],
    "Redis": ["redis", "bullmq"],
    "Docker": ["docker", "docker compose", "dockerfile"],
    "Kubernetes": ["kubernetes", "k8s"],
    "Git": ["git", "github", "gitlab"],
    "GitHub Actions": ["github actions", "ci/cd", "cicd"],
    "Linux": ["linux", "ubuntu", "bash"],
    "REST API": ["rest api", "restful", "openapi", "swagger"],
    "GraphQL": ["graphql"],
    "Microservices": ["microservices", "microservice"],
    "Machine Learning": ["machine learning", "học máy", "ml"],
    "NLP": ["nlp", "natural language processing", "xử lý ngôn ngữ tự nhiên"],
    "Scikit-learn": ["scikit-learn", "sklearn"],
    "PyTorch": ["pytorch"],
    "Tailwind CSS": ["tailwind", "tailwindcss", "tailwind css"],
}

# Market Association Rules (co-occurring skill recommendations)
SKILL_ASSOCIATION_RULES: dict[str, list[str]] = {
    "NestJS": ["TypeScript", "PostgreSQL", "Redis", "Docker", "REST API"],
    "React": ["TypeScript", "Tailwind CSS", "Next.js", "Git", "REST API"],
    "FastAPI": ["Python", "PostgreSQL", "Docker", "Machine Learning", "Redis"],
    "Python": ["FastAPI", "Scikit-learn", "NLP", "PostgreSQL", "Docker"],
    "PostgreSQL": ["Docker", "Redis", "SQL", "REST API"],
    "Docker": ["Linux", "GitHub Actions", "Kubernetes", "PostgreSQL"],
    "Flutter": ["REST API", "Git", "PostgreSQL", "Node.js"],
}

EXP_PATTERNS = [
    re.compile(r"(\d{1,2})\s*\+?\s*(?:years?|yrs?)\s*(?:of\s+)?(?:experience|exp)?", re.IGNORECASE),
    re.compile(r"(\d{1,2})\s*\+?\s*năm\s*(?:kinh\s*nghiệm)?", re.IGNORECASE),
]


@dataclass
class ExtractedSkill:
    name: str
    normalized_name: str
    confidence: float


def normalize_skill_name(name: str) -> str:
    return re.sub(r"\s+", " ", name.strip().lower())


def extract_skills_from_text(text: str) -> list[ExtractedSkill]:
    """Extracts normalized IT skills from English/Vietnamese CV text."""
    lowered = text.lower()
    found: list[ExtractedSkill] = []

    for canonical, aliases in SKILL_TAXONOMY.items():
        matched_alias = False
        for alias in aliases:
            pattern = r"(?<![a-z0-9])" + re.escape(alias) + r"(?![a-z0-9])"
            if re.search(pattern, lowered):
                matched_alias = True
                break
        if matched_alias:
            confidence = 0.96 if canonical.lower() in lowered else 0.88
            found.append(
                ExtractedSkill(
                    name=canonical,
                    normalized_name=normalize_skill_name(canonical),
                    confidence=confidence,
                )
            )

    return found


def extract_years_experience(text: str) -> int:
    """Estimates years of experience from English/Vietnamese phrases in CV text."""
    candidates: list[int] = []
    for pattern in EXP_PATTERNS:
        for match in pattern.findall(text):
            val = int(match)
            if 0 <= val <= 35:
                candidates.append(val)
    return max(candidates) if candidates else 0


def recommend_adjacent_skills(current_skills: list[str], top_k: int = 5) -> list[str]:
    """Suggests high-value companion skills using market co-occurrence association rules."""
    current_norm = {normalize_skill_name(s) for s in current_skills}
    scores: dict[str, int] = {}

    for skill in current_skills:
        for canonical, companions in SKILL_ASSOCIATION_RULES.items():
            if normalize_skill_name(canonical) == normalize_skill_name(skill):
                for companion in companions:
                    if normalize_skill_name(companion) not in current_norm:
                        scores[companion] = scores.get(companion, 0) + 1

    ranked = sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))
    return [name for name, _ in ranked[:top_k]]
