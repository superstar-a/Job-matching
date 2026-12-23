import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CvParseStatus, JobStatus, Prisma, Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import type { AuthenticatedUser } from '../auth/types/auth.types';
import { validateCvBuffer } from './file-validation.util';

interface AiAnalyzeResponse {
  extracted_text: string;
  word_count: number;
  years_experience: number;
  skills: Array<{ name: string; normalized_name: string; confidence: number }>;
  recommended_adjacent_skills: string[];
}

interface AiMatchBatchResponse {
  model_version: string;
  results: Array<{
    job_id: string;
    model_version: string;
    match_score: number;
    breakdown: Record<string, number>;
    matched_skills: string[];
    missing_required_skills: string[];
    missing_preferred_skills: string[];
    recommendation: string;
  }>;
}

export function normalizeUploadFilename(rawName: string | undefined, fallback: string): string {
  if (!rawName || !rawName.trim()) {
    return fallback;
  }
  const chars = Array.from(rawName);
  const hasHighUnicode = chars.some((ch) => ch.charCodeAt(0) > 0xff);
  const hasLatin1Mojibake = chars.some((ch) => {
    const code = ch.charCodeAt(0);
    return code >= 0x80 && code <= 0xff;
  });
  let normalized = rawName;
  if (!hasHighUnicode && hasLatin1Mojibake) {
    const decoded = Buffer.from(rawName, 'latin1').toString('utf8');
    if (!decoded.includes('\ufffd')) {
      normalized = decoded;
    }
  }
  return normalized.normalize('NFC').trim().slice(0, 200) || fallback;
}

@Injectable()
export class CvsService {
  private readonly logger = new Logger(CvsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly configService: ConfigService,
  ) {}

  async createFromUpload(
    userId: string,
    file: { originalname: string; buffer: Buffer } | undefined,
    enqueueJob: (cvId: string) => Promise<void>,
  ) {
    const validated = validateCvBuffer(file?.buffer, userId);
    const safeFilename = normalizeUploadFilename(file?.originalname, `cv.${validated.extension}`);

    await this.storage.uploadObject(validated.storageKey, file!.buffer, validated.detectedMime);

    const existingCount = await this.prisma.cv.count({ where: { userId } });

    const cv = await this.prisma.cv.create({
      data: {
        userId,
        originalFilename: safeFilename,
        storageKey: validated.storageKey,
        mimeType: validated.detectedMime,
        fileSizeBytes: file!.buffer.length,
        parseStatus: CvParseStatus.PENDING,
        isPrimary: existingCount === 0,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'CV_UPLOADED',
        resourceType: 'CV',
        resourceId: cv.id,
        metadata: { filename: safeFilename, sizeBytes: cv.fileSizeBytes },
      },
    });

    await enqueueJob(cv.id);
    return cv;
  }

  async findMine(userId: string) {
    return this.prisma.cv.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        cvSkills: {
          include: { skill: { select: { id: true, name: true, normalizedName: true } } },
        },
        _count: { select: { matchResults: true } },
      },
    });
  }

  async findOneWithOwnership(cvId: string, user: AuthenticatedUser) {
    const cv = await this.prisma.cv.findUnique({
      where: { id: cvId },
      include: {
        cvSkills: {
          include: { skill: { select: { id: true, name: true, normalizedName: true } } },
        },
      },
    });
    if (!cv) {
      throw new NotFoundException({ code: 'CV_NOT_FOUND', message: 'Không tìm thấy CV.' });
    }
    if (user.role !== Role.ADMIN && cv.userId !== user.id) {
      throw new ForbiddenException({
        code: 'CV_FORBIDDEN',
        message: 'Bạn không có quyền truy cập CV của người dùng khác.',
      });
    }
    return cv;
  }

  async remove(cvId: string, user: AuthenticatedUser) {
    const cv = await this.findOneWithOwnership(cvId, user);
    await this.storage.deleteObject(cv.storageKey);
    await this.prisma.cv.delete({ where: { id: cvId } });
    return { deleted: true, id: cvId };
  }

  async getMatches(cvId: string, user: AuthenticatedUser) {
    await this.findOneWithOwnership(cvId, user);
    return this.prisma.matchResult.findMany({
      where: { cvId },
      orderBy: { matchScore: 'desc' },
      include: {
        job: {
          include: {
            company: { select: { id: true, name: true, location: true } },
            jobSkills: {
              include: { skill: { select: { id: true, name: true, normalizedName: true } } },
            },
          },
        },
      },
    });
  }

  /**
   * Executed asynchronously by BullMQ worker:
   * Downloads CV from RustFS -> calls AI Service -> persists skills & ranked match_results.
   */
  async processCvAnalysis(cvId: string): Promise<void> {
    const cv = await this.prisma.cv.findUnique({ where: { id: cvId } });
    if (!cv) return;

    await this.prisma.cv.update({
      where: { id: cvId },
      data: { parseStatus: CvParseStatus.PROCESSING, errorMessage: null },
    });

    try {
      const fileBuffer = await this.storage.downloadObject(cv.storageKey);
      const analysis = await this.callAiAnalyze(fileBuffer, cv.mimeType);

      await this.prisma.cvSkill.deleteMany({ where: { cvId } });
      for (const item of analysis.skills) {
        const skill = await this.prisma.skill.upsert({
          where: { normalizedName: item.normalized_name },
          update: {},
          create: { name: item.name, normalizedName: item.normalized_name },
        });
        await this.prisma.cvSkill.upsert({
          where: { cvId_skillId: { cvId, skillId: skill.id } },
          update: { confidence: item.confidence },
          create: { cvId, skillId: skill.id, confidence: item.confidence },
        });
      }

      const publishedJobs = await this.prisma.job.findMany({
        where: { status: JobStatus.PUBLISHED },
        include: { jobSkills: { include: { skill: true } } },
        take: 100,
      });

      if (publishedJobs.length > 0) {
        const matchResponse = await this.callAiMatchBatch(
          analysis.extracted_text,
          analysis.skills.map((s) => s.name),
          analysis.years_experience,
          publishedJobs,
        );

        for (const result of matchResponse.results) {
          await this.prisma.matchResult.upsert({
            where: { cvId_jobId: { cvId, jobId: result.job_id } },
            update: {
              matchScore: result.match_score,
              modelVersion: result.model_version,
              explanation: {
                breakdown: result.breakdown,
                matched_skills: result.matched_skills,
                missing_required_skills: result.missing_required_skills,
                missing_preferred_skills: result.missing_preferred_skills,
                recommendation: result.recommendation,
              } as Prisma.InputJsonValue,
              calculatedAt: new Date(),
            },
            create: {
              cvId,
              jobId: result.job_id,
              matchScore: result.match_score,
              modelVersion: result.model_version,
              explanation: {
                breakdown: result.breakdown,
                matched_skills: result.matched_skills,
                missing_required_skills: result.missing_required_skills,
                missing_preferred_skills: result.missing_preferred_skills,
                recommendation: result.recommendation,
              } as Prisma.InputJsonValue,
            },
          });
        }
      }

      await this.prisma.cv.update({
        where: { id: cvId },
        data: {
          extractedText: analysis.extracted_text,
          parsedMetadata: {
            wordCount: analysis.word_count,
            yearsExperience: analysis.years_experience,
            recommendedAdjacentSkills: analysis.recommended_adjacent_skills,
          } as Prisma.InputJsonValue,
          parseStatus: CvParseStatus.COMPLETED,
          errorMessage: null,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown CV analysis error';
      this.logger.error(`CV analysis failed for ${cvId}: ${message}`);
      await this.prisma.cv.update({
        where: { id: cvId },
        data: { parseStatus: CvParseStatus.FAILED, errorMessage: message.slice(0, 500) },
      });
    }
  }

  private async callAiAnalyze(fileBuffer: Buffer, mimeType: string): Promise<AiAnalyzeResponse> {
    const aiUrl = this.configService.get<string>('AI_SERVICE_URL', 'http://localhost:8000');
    const apiKey = this.configService.get<string>('INTERNAL_API_KEY', 'dev-internal-api-key');

    try {
      const res = await fetch(`${aiUrl}/internal/v1/cv/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Api-Key': apiKey,
        },
        body: JSON.stringify({
          file_base64: fileBuffer.toString('base64'),
          mime_type: mimeType,
        }),
      });
      if (!res.ok) {
        throw new Error(`AI analyze returned HTTP ${res.status}`);
      }
      return (await res.json()) as AiAnalyzeResponse;
    } catch (err) {
      if (this.configService.get<string>('NODE_ENV') === 'test') {
        // Deterministic fallback for isolated Backend integration tests without AI container
        const fallbackText = fileBuffer.toString('utf-8').replace(/[^\x20-\x7E\n]/g, ' ');
        return {
          extracted_text: fallbackText.trim() || 'TypeScript NestJS PostgreSQL Docker',
          word_count: 4,
          years_experience: 2,
          skills: [
            { name: 'TypeScript', normalized_name: 'typescript', confidence: 0.95 },
            { name: 'NestJS', normalized_name: 'nestjs', confidence: 0.95 },
            { name: 'PostgreSQL', normalized_name: 'postgresql', confidence: 0.95 },
          ],
          recommended_adjacent_skills: ['Redis', 'Docker'],
        };
      }
      throw err;
    }
  }

  private async callAiMatchBatch(
    cvText: string,
    candidateSkills: string[],
    candidateYearsExp: number,
    jobs: Array<{
      id: string;
      title: string;
      description: string;
      requirements: string;
      minYearsExp: number;
      jobSkills: Array<{ isRequired: boolean; skill: { name: string } }>;
    }>,
  ): Promise<AiMatchBatchResponse> {
    const aiUrl = this.configService.get<string>('AI_SERVICE_URL', 'http://localhost:8000');
    const apiKey = this.configService.get<string>('INTERNAL_API_KEY', 'dev-internal-api-key');

    const payload = {
      cv_text: cvText,
      candidate_skills: candidateSkills,
      candidate_years_exp: candidateYearsExp,
      jobs: jobs.map((j) => ({
        job_id: j.id,
        title: j.title,
        description: j.description,
        requirements: j.requirements,
        min_years_exp: j.minYearsExp,
        required_skills: j.jobSkills.filter((s) => s.isRequired).map((s) => s.skill.name),
        preferred_skills: j.jobSkills.filter((s) => !s.isRequired).map((s) => s.skill.name),
      })),
    };

    try {
      const res = await fetch(`${aiUrl}/internal/v1/match/batch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Internal-Api-Key': apiKey,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        throw new Error(`AI match/batch returned HTTP ${res.status}`);
      }
      return (await res.json()) as AiMatchBatchResponse;
    } catch (err) {
      if (this.configService.get<string>('NODE_ENV') === 'test') {
        const candSet = new Set(candidateSkills.map((s) => s.toLowerCase()));
        return {
          model_version: 'test-fallback-v2',
          results: jobs.map((j) => {
            const reqSkills = j.jobSkills.filter((s) => s.isRequired).map((s) => s.skill.name);
            const matched = reqSkills.filter((s) => candSet.has(s.toLowerCase()));
            const missing = reqSkills.filter((s) => !candSet.has(s.toLowerCase()));
            const score = reqSkills.length
              ? Math.round((matched.length / reqSkills.length) * 100)
              : 75;
            return {
              job_id: j.id,
              model_version: 'test-fallback-v2',
              match_score: score,
              breakdown: { required_skills_score: score },
              matched_skills: matched,
              missing_required_skills: missing,
              missing_preferred_skills: [],
              recommendation: score >= 75 ? 'HIGH_FIT' : 'MODERATE_FIT',
            };
          }),
        };
      }
      throw err;
    }
  }
}
