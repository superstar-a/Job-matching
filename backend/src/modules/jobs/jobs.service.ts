import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JobSourceType, JobStatus, Prisma, Role, WorkMode } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/auth.types';
import { slugifyCompanyName } from '../companies/companies.service';
import { CreateJobDto, RunCrawlerDto, ScrapedJobInputDto, UpdateJobDto } from './dto/job.dto';

export interface JobSearchParams {
  q?: string;
  workMode?: WorkMode;
  location?: string;
  skill?: string;
  sourceName?: string;
  minSalary?: number;
  page?: number;
  limit?: number;
}

const JOB_INCLUDE = {
  company: { select: { id: true, name: true, slug: true, location: true, website: true } },
  jobSkills: {
    include: { skill: { select: { id: true, name: true, normalizedName: true, category: true } } },
  },
} satisfies Prisma.JobInclude;

function normalizeSkill(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

@Injectable()
export class JobsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async search(params: JobSearchParams) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(50, Math.max(1, params.limit || 20));
    const skip = (page - 1) * limit;

    const andFilters: Prisma.JobWhereInput[] = [
      { status: JobStatus.PUBLISHED },
      { OR: [{ expiresAt: null }, { expiresAt: { gte: new Date() } }] },
    ];

    if (params.q && params.q.trim().length > 0) {
      const term = params.q.trim();
      andFilters.push({
        OR: [
          { title: { contains: term, mode: 'insensitive' } },
          { description: { contains: term, mode: 'insensitive' } },
          { requirements: { contains: term, mode: 'insensitive' } },
          { company: { name: { contains: term, mode: 'insensitive' } } },
        ],
      });
    }

    if (params.workMode) {
      andFilters.push({ workMode: params.workMode });
    }

    if (params.sourceName && params.sourceName.trim().length > 0) {
      const src = params.sourceName.trim().toLowerCase();
      if (src === 'manual') {
        andFilters.push({ sourceType: JobSourceType.MANUAL });
      } else {
        andFilters.push({ sourceName: src });
      }
    }

    if (params.location && params.location.trim().length > 0) {
      andFilters.push({ location: { contains: params.location.trim(), mode: 'insensitive' } });
    }

    if (params.minSalary !== undefined && !Number.isNaN(params.minSalary)) {
      andFilters.push({ salaryMax: { gte: params.minSalary } });
    }

    if (params.skill && params.skill.trim().length > 0) {
      andFilters.push({
        jobSkills: {
          some: {
            skill: {
              normalizedName: { contains: normalizeSkill(params.skill) },
            },
          },
        },
      });
    }

    const where: Prisma.JobWhereInput = { AND: andFilters };

    const [items, total] = await Promise.all([
      this.prisma.job.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ publishedAt: 'desc' }, { createdAt: 'desc' }],
        include: JOB_INCLUDE,
      }),
      this.prisma.job.count({ where }),
    ]);

    return {
      data: items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string) {
    const job = await this.prisma.job.findUnique({
      where: { id },
      include: JOB_INCLUDE,
    });
    if (!job) {
      throw new NotFoundException({ code: 'JOB_NOT_FOUND', message: 'Không tìm thấy tin tuyển dụng.' });
    }
    return job;
  }

  async findMine(userId: string) {
    return this.prisma.job.findMany({
      where: { createdById: userId },
      orderBy: { createdAt: 'desc' },
      include: {
        ...JOB_INCLUDE,
        _count: { select: { applications: true } },
      },
    });
  }

  async create(user: AuthenticatedUser, dto: CreateJobDto) {
    if (
      dto.salaryMin !== undefined &&
      dto.salaryMax !== undefined &&
      dto.salaryMin > dto.salaryMax
    ) {
      throw new BadRequestException({
        code: 'INVALID_SALARY_RANGE',
        message: 'Lương tối thiểu không được lớn hơn lương tối đa.',
      });
    }

    const company = await this.prisma.company.findUnique({ where: { id: dto.companyId } });
    if (!company) {
      throw new NotFoundException({ code: 'COMPANY_NOT_FOUND', message: 'Không tìm thấy công ty.' });
    }
    if (user.role !== Role.ADMIN && company.ownerId !== user.id) {
      throw new ForbiddenException({
        code: 'COMPANY_FORBIDDEN',
        message: 'Bạn chỉ có thể đăng tin cho công ty thuộc quyền quản lý của mình.',
      });
    }

    const job = await this.prisma.job.create({
      data: {
        companyId: dto.companyId,
        createdById: user.id,
        title: dto.title.trim(),
        description: dto.description.trim(),
        requirements: dto.requirements.trim(),
        location: dto.location.trim(),
        workMode: dto.workMode ?? WorkMode.ONSITE,
        salaryMin: dto.salaryMin,
        salaryMax: dto.salaryMax,
        currency: dto.currency ?? 'VND',
        minYearsExp: dto.minYearsExp ?? 0,
        sourceType: JobSourceType.MANUAL,
        sourceName: 'internal',
        status: dto.status ?? JobStatus.PUBLISHED,
      },
    });

    await this.syncJobSkills(job.id, dto.requiredSkills ?? [], dto.preferredSkills ?? []);
    return this.findById(job.id);
  }

  async update(jobId: string, user: AuthenticatedUser, dto: UpdateJobDto) {
    const job = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!job) {
      throw new NotFoundException({ code: 'JOB_NOT_FOUND', message: 'Không tìm thấy tin tuyển dụng.' });
    }
    if (user.role !== Role.ADMIN && job.createdById !== user.id) {
      throw new ForbiddenException({
        code: 'JOB_FORBIDDEN',
        message: 'Bạn không có quyền chỉnh sửa tin tuyển dụng này.',
      });
    }

    await this.prisma.job.update({
      where: { id: jobId },
      data: {
        title: dto.title?.trim(),
        description: dto.description?.trim(),
        requirements: dto.requirements?.trim(),
        location: dto.location?.trim(),
        workMode: dto.workMode,
        salaryMin: dto.salaryMin,
        salaryMax: dto.salaryMax,
        minYearsExp: dto.minYearsExp,
        status: dto.status,
      },
    });

    if (dto.requiredSkills !== undefined || dto.preferredSkills !== undefined) {
      await this.prisma.jobSkill.deleteMany({ where: { jobId } });
      await this.syncJobSkills(jobId, dto.requiredSkills ?? [], dto.preferredSkills ?? []);
    }

    return this.findById(jobId);
  }

  async remove(jobId: string, user: AuthenticatedUser) {
    const job = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!job) {
      throw new NotFoundException({ code: 'JOB_NOT_FOUND', message: 'Không tìm thấy tin tuyển dụng.' });
    }
    if (user.role !== Role.ADMIN && job.createdById !== user.id) {
      throw new ForbiddenException({
        code: 'JOB_FORBIDDEN',
        message: 'Bạn không có quyền xóa tin tuyển dụng này.',
      });
    }

    await this.prisma.job.delete({ where: { id: jobId } });
    return { deleted: true, id: jobId };
  }

  async saveJob(userId: string, jobId: string) {
    await this.findById(jobId);
    await this.prisma.savedJob.upsert({
      where: { userId_jobId: { userId, jobId } },
      update: {},
      create: { userId, jobId },
    });
    return { saved: true, jobId };
  }

  async unsaveJob(userId: string, jobId: string) {
    await this.prisma.savedJob.deleteMany({ where: { userId, jobId } });
    return { saved: false, jobId };
  }

  async getSavedJobs(userId: string) {
    const rows = await this.prisma.savedJob.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { job: { include: JOB_INCLUDE } },
    });
    return rows.map((r) => ({ savedAt: r.createdAt, job: r.job }));
  }

  async runCrawlerSync(adminId: string | null, dto: RunCrawlerDto) {
    const sourceName = dto.sourceName ?? 'vn-jobboard';
    let scrapedJobs: ScrapedJobInputDto[];

    if (dto.jobsOverride) {
      scrapedJobs = dto.jobsOverride;
    } else {
      const aiUrl = this.configService.getOrThrow<string>('AI_SERVICE_URL');
      const apiKey = this.configService.getOrThrow<string>('INTERNAL_API_KEY');
      let response: Response;
      try {
        response = await fetch(`${aiUrl}/internal/v1/crawler/scrape`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Internal-Api-Key': apiKey,
          },
          body: JSON.stringify({ source_name: sourceName, limit: dto.limit ?? 20 }),
        });
      } catch {
        throw new ServiceUnavailableException({
          code: 'AI_SERVICE_UNREACHABLE',
          message: 'Không thể kết nối tới AI Crawler Service.',
        });
      }

      if (!response.ok) {
        throw new ServiceUnavailableException({
          code: 'CRAWLER_FAILED',
          message: `AI Crawler trả về lỗi ${response.status}.`,
        });
      }

      const payload = (await response.json()) as { jobs: ScrapedJobInputDto[] };
      scrapedJobs = payload.jobs ?? [];
    }

    let createdCount = 0;
    let updatedCount = 0;

    for (const item of scrapedJobs) {
      const slug = slugifyCompanyName(item.company_name) || `company-${item.external_id}`;
      const company = await this.prisma.company.upsert({
        where: { slug },
        update: {},
        create: {
          name: item.company_name.trim(),
          slug,
          location: item.location.trim(),
        },
      });

      const existing = await this.prisma.job.findUnique({
        where: {
          uq_jobs_source_external: {
            sourceName: item.source_name || sourceName,
            externalId: item.external_id,
          },
        },
      });

      const parsedExpiresAt = item.expires_at ? new Date(item.expires_at) : null;
      const validExpiresAt =
        parsedExpiresAt && !Number.isNaN(parsedExpiresAt.getTime()) ? parsedExpiresAt : undefined;

      const upserted = await this.prisma.job.upsert({
        where: {
          uq_jobs_source_external: {
            sourceName: item.source_name || sourceName,
            externalId: item.external_id,
          },
        },
        update: {
          title: item.title.trim(),
          description: item.description.trim(),
          requirements: item.requirements.trim(),
          location: item.location.trim(),
          workMode: item.work_mode ?? WorkMode.ONSITE,
          salaryMin: item.salary_min ?? undefined,
          salaryMax: item.salary_max ?? undefined,
          minYearsExp: item.min_years_exp ?? 0,
          sourceUrl: item.source_url ?? undefined,
          expiresAt: validExpiresAt,
        },
        create: {
          companyId: company.id,
          title: item.title.trim(),
          description: item.description.trim(),
          requirements: item.requirements.trim(),
          location: item.location.trim(),
          workMode: item.work_mode ?? WorkMode.ONSITE,
          salaryMin: item.salary_min ?? undefined,
          salaryMax: item.salary_max ?? undefined,
          minYearsExp: item.min_years_exp ?? 0,
          sourceType: JobSourceType.SCRAPED,
          sourceName: item.source_name || sourceName,
          externalId: item.external_id,
          sourceUrl: item.source_url ?? undefined,
          expiresAt: validExpiresAt,
          status: JobStatus.PUBLISHED,
        },
      });

      if (existing) {
        updatedCount += 1;
      } else {
        createdCount += 1;
      }

      await this.prisma.jobSkill.deleteMany({ where: { jobId: upserted.id } });
      await this.syncJobSkills(
        upserted.id,
        item.required_skills ?? [],
        item.preferred_skills ?? [],
      );
    }

    const expiredClosed = await this.prisma.job.updateMany({
      where: {
        status: JobStatus.PUBLISHED,
        expiresAt: { lt: new Date() },
      },
      data: { status: JobStatus.CLOSED },
    });

    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        action: 'ADMIN_CRAWLER_SYNCED',
        resourceType: 'JOB',
        metadata: {
          sourceName,
          totalScraped: scrapedJobs.length,
          createdCount,
          updatedCount,
          expiredClosedCount: expiredClosed.count,
        },
      },
    });

    return {
      sourceName,
      totalScraped: scrapedJobs.length,
      createdCount,
      updatedCount,
      expiredClosedCount: expiredClosed.count,
    };
  }

  private async syncJobSkills(
    jobId: string,
    requiredSkills: string[],
    preferredSkills: string[],
  ): Promise<void> {
    const entries: Array<{ name: string; isRequired: boolean }> = [
      ...requiredSkills.map((name) => ({ name, isRequired: true })),
      ...preferredSkills.map((name) => ({ name, isRequired: false })),
    ];

    const seen = new Set<string>();
    for (const entry of entries) {
      const normalizedName = normalizeSkill(entry.name);
      if (!normalizedName || seen.has(normalizedName)) continue;
      seen.add(normalizedName);

      const skill = await this.prisma.skill.upsert({
        where: { normalizedName },
        update: {},
        create: { name: entry.name.trim(), normalizedName },
      });

      await this.prisma.jobSkill.upsert({
        where: { jobId_skillId: { jobId, skillId: skill.id } },
        update: { isRequired: entry.isRequired },
        create: { jobId, skillId: skill.id, isRequired: entry.isRequired },
      });
    }
  }
}
