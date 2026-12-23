export type UserRole = 'CANDIDATE' | 'RECRUITER' | 'ADMIN';
export type AccountStatus = 'ACTIVE' | 'SUSPENDED';
export type WorkMode = 'ONSITE' | 'HYBRID' | 'REMOTE';
export type CvParseStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
export type ApplicationStatus =
  | 'APPLIED'
  | 'REVIEWING'
  | 'INTERVIEW'
  | 'OFFER'
  | 'REJECTED'
  | 'WITHDRAWN';

export interface CandidateProfile {
  id: string;
  headline: string | null;
  yearsExperience: number;
  location: string | null;
  expectedSalaryMin: number | null;
  expectedSalaryMax: number | null;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  status?: AccountStatus;
  createdAt?: string;
  candidateProfile?: CandidateProfile | null;
}

export interface Company {
  id: string;
  name: string;
  slug: string;
  website?: string | null;
  location?: string | null;
  description?: string | null;
  _count?: { jobs: number };
}

export interface SkillItem {
  id: number;
  name: string;
  normalizedName: string;
  category?: string;
}

export interface JobSkill {
  isRequired: boolean;
  skill: SkillItem;
}

export interface JobItem {
  id: string;
  title: string;
  description: string;
  requirements: string;
  location: string;
  workMode: WorkMode;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string;
  minYearsExp: number;
  sourceType: 'MANUAL' | 'SCRAPED';
  sourceName: string;
  sourceUrl?: string | null;
  status: 'DRAFT' | 'PUBLISHED' | 'CLOSED';
  publishedAt?: string | null;
  expiresAt?: string | null;
  company: {
    id: string;
    name: string;
    location?: string | null;
    website?: string | null;
  };
  jobSkills: JobSkill[];
  _count?: { applications: number };
}

export interface CvItem {
  id: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  extractedText?: string | null;
  parseStatus: CvParseStatus;
  errorMessage?: string | null;
  isPrimary: boolean;
  createdAt: string;
  parsedMetadata?: {
    wordCount?: number;
    yearsExperience?: number;
    recommendedAdjacentSkills?: string[];
  } | null;
  cvSkills?: Array<{ confidence: number; skill: SkillItem }>;
  _count?: { matchResults: number };
}

export interface MatchExplanation {
  breakdown?: {
    required_skills_score?: number;
    preferred_skills_score?: number;
    semantic_similarity_score?: number;
    experience_fit_score?: number;
  };
  matched_skills?: string[];
  missing_required_skills?: string[];
  missing_preferred_skills?: string[];
  recommendation?: 'HIGH_FIT' | 'MODERATE_FIT' | 'LOW_FIT';
}

export interface MatchResultItem {
  id: string;
  cvId: string;
  jobId: string;
  matchScore: number;
  modelVersion: string;
  explanation: MatchExplanation;
  calculatedAt: string;
  job: JobItem;
}

export interface ApplicationItem {
  id: string;
  jobId: string;
  cvId?: string | null;
  status: ApplicationStatus;
  coverLetter?: string | null;
  recruiterNote?: string | null;
  appliedAt: string;
  job?: JobItem;
  cv?: { id: string; originalFilename: string; parseStatus?: CvParseStatus } | null;
  user?: {
    id: string;
    fullName: string;
    email: string;
    candidateProfile?: CandidateProfile | null;
  };
}

export interface OutreachDraft {
  jobId: string;
  jobTitle: string;
  companyName: string;
  sourceUrl?: string | null;
  cvId: string | null;
  cvFilename: string | null;
  recipientEmail: string | null;
  hasContactEmail: boolean;
  contactWarning: string | null;
  matchedSkills: string[];
  missingSkills: string[];
  subject: string;
  emailBody: string;
  tailoredCvSummary: string;
}

export interface SendOutreachResult {
  application: ApplicationItem;
  deliveryMode: string;
  recipientEmail: string;
  mailtoUrl: string;
  message: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
