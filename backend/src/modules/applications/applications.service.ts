import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ApplicationStatus, JobStatus, Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/auth.types';
import {
  CreateApplicationDto,
  DraftOutreachDto,
  SendOutreachDto,
  UpdateApplicationStatusDto,
} from './dto/application.dto';

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const IGNORED_EMAIL_DOMAINS = ['example.com', 'noreply', 'no-reply', 'sentry.io'];

export function extractRecruiterEmail(text: string): string | null {
  const matches = text.match(EMAIL_RE) ?? [];
  for (const candidate of matches) {
    const lower = candidate.toLowerCase();
    if (!IGNORED_EMAIL_DOMAINS.some((blocked) => lower.includes(blocked))) {
      return candidate;
    }
  }
  return null;
}

@Injectable()
export class ApplicationsService {
  constructor(private readonly prisma: PrismaService) {}

  async apply(userId: string, dto: CreateApplicationDto) {
    const job = await this.prisma.job.findUnique({ where: { id: dto.jobId } });
    if (!job || job.status !== JobStatus.PUBLISHED) {
      throw new NotFoundException({
        code: 'JOB_UNAVAILABLE',
        message: 'Tin tuyển dụng không tồn tại hoặc đã đóng.',
      });
    }

    if (dto.cvId) {
      const cv = await this.prisma.cv.findUnique({ where: { id: dto.cvId } });
      if (!cv || cv.userId !== userId) {
        throw new ForbiddenException({
          code: 'CV_OWNERSHIP_REQUIRED',
          message: 'CV đính kèm không thuộc tài khoản của bạn.',
        });
      }
    }

    const existing = await this.prisma.application.findUnique({
      where: { userId_jobId: { userId, jobId: dto.jobId } },
    });
    if (existing) {
      throw new ConflictException({
        code: 'ALREADY_APPLIED',
        message: 'Bạn đã ứng tuyển vào vị trí này trước đó.',
      });
    }

    return this.prisma.application.create({
      data: {
        userId,
        jobId: dto.jobId,
        cvId: dto.cvId,
        coverLetter: dto.coverLetter?.trim(),
        status: ApplicationStatus.APPLIED,
      },
      include: {
        job: { include: { company: { select: { id: true, name: true, location: true } } } },
        cv: { select: { id: true, originalFilename: true } },
      },
    });
  }

  async findMyApplications(userId: string) {
    return this.prisma.application.findMany({
      where: { userId },
      orderBy: { appliedAt: 'desc' },
      include: {
        job: {
          include: {
            company: { select: { id: true, name: true, location: true, website: true } },
            jobSkills: {
              include: { skill: { select: { id: true, name: true, normalizedName: true } } },
            },
          },
        },
        cv: { select: { id: true, originalFilename: true } },
      },
    });
  }

  async draftOutreach(userId: string, dto: DraftOutreachDto) {
    const [user, job, cv] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        include: { candidateProfile: true },
      }),
      this.prisma.job.findUnique({
        where: { id: dto.jobId },
        include: {
          company: true,
          jobSkills: { include: { skill: true } },
        },
      }),
      dto.cvId
        ? this.prisma.cv.findUnique({
            where: { id: dto.cvId },
            include: { cvSkills: { include: { skill: true } } },
          })
        : this.prisma.cv.findFirst({
            where: { userId },
            orderBy: { createdAt: 'desc' },
            include: { cvSkills: { include: { skill: true } } },
          }),
    ]);

    if (!job || job.status !== JobStatus.PUBLISHED) {
      throw new NotFoundException({
        code: 'JOB_UNAVAILABLE',
        message: 'Tin tuyển dụng không tồn tại hoặc đã đóng.',
      });
    }
    if (cv && cv.userId !== userId) {
      throw new ForbiddenException({
        code: 'CV_OWNERSHIP_REQUIRED',
        message: 'CV không thuộc tài khoản của bạn.',
      });
    }

    const recruiterEmail = extractRecruiterEmail(
      `${job.description}\n${job.requirements}\n${job.company.description ?? ''}`,
    );

    const cvSkillNames = (cv?.cvSkills ?? []).map((cs) => cs.skill.name);
    const cvSkillNorms = new Set(cvSkillNames.map((s) => s.toLowerCase()));
    const jobReqSkills = job.jobSkills.filter((js) => js.isRequired).map((js) => js.skill.name);
    const matchedSkills = jobReqSkills.filter((s) => cvSkillNorms.has(s.toLowerCase()));
    const missingSkills = jobReqSkills.filter((s) => !cvSkillNorms.has(s.toLowerCase()));

    const candidateName = user?.fullName || 'Ứng viên';
    const headline = user?.candidateProfile?.headline || 'Software Engineering Student / Developer';
    const yearsExp = user?.candidateProfile?.yearsExperience ?? 0;

    const subject = `[Ứng tuyển] ${job.title} - ${candidateName}`;
    const matchedLine =
      matchedSkills.length > 0
        ? `Các kỹ năng nổi bật của em khớp trực tiếp với yêu cầu công ty: ${matchedSkills.join(', ')}.`
        : cvSkillNames.length > 0
          ? `Nền tảng kỹ thuật hiện tại của em gồm: ${cvSkillNames.slice(0, 8).join(', ')}.`
          : 'Em có nền tảng phát triển phần mềm và tinh thần chủ động học hỏi nhanh.';

    const emailBody = [
      `Kính gửi Bộ phận Tuyển dụng ${job.company.name},`,
      '',
      `Em tên là ${candidateName} (${headline}). Qua tìm hiểu tin tuyển dụng vị trí "${job.title}", em rất ấn tượng với môi trường làm việc tại ${job.company.name} và mong muốn được ứng tuyển.`,
      '',
      matchedLine,
      yearsExp > 0
        ? `Em đã có ${yearsExp} năm kinh nghiệm thực tế và các dự án phần mềm hoàn chỉnh đính kèm trong CV.`
        : 'Em đã tự xây dựng các dự án thực chiến Full-Stack / AI có kiểm thử tự động và sẵn sàng bắt nhịp nhanh với dự án của đội ngũ.',
      '',
      'Em xin đính kèm CV đã được tinh chỉnh theo đúng yêu cầu vị trí. Rất mong nhận được phản hồi và cơ hội trao đổi phỏng vấn cùng quý công ty.',
      '',
      'Trân trọng,',
      candidateName,
      user?.email ?? '',
    ].join('\n');

    const tailoredCvSummary = [
      `# CV TỐI ƯU CHO VỊ TRÍ: ${job.title} (${job.company.name})`,
      `- Ứng viên: ${candidateName} | Email: ${user?.email ?? ''}`,
      `- CV gốc sử dụng: ${cv?.originalFilename ?? 'Chưa chọn CV'}`,
      `- Kỹ năng ưu tiên đẩy lên đầu CV (khớp JD): ${matchedSkills.length > 0 ? matchedSkills.join(', ') : cvSkillNames.slice(0, 6).join(', ') || 'Cập nhật theo hồ sơ'}`,
      missingSkills.length > 0
        ? `- Kỹ năng JD yêu cầu cần nhấn mạnh thêm / chuẩn bị phỏng vấn: ${missingSkills.join(', ')}`
        : '- Hồ sơ đã phủ đầy đủ các kỹ năng bắt buộc chính của JD!',
      `- Đề xuất tóm tắt mục tiêu (Summary): Ứng tuyển vị trí ${job.title} tại ${job.company.name}, vận dụng thế mạnh ${matchedSkills.slice(0, 4).join(', ') || cvSkillNames.slice(0, 4).join(', ') || 'phát triển phần mềm'} để đóng góp ngay vào sản phẩm.`,
    ].join('\n');

    return {
      jobId: job.id,
      jobTitle: job.title,
      companyName: job.company.name,
      sourceUrl: job.sourceUrl,
      cvId: cv?.id ?? null,
      cvFilename: cv?.originalFilename ?? null,
      recipientEmail: recruiterEmail,
      hasContactEmail: Boolean(recruiterEmail),
      contactWarning: recruiterEmail
        ? null
        : 'Không tìm thấy email nhà tuyển dụng trong nội dung JD này. Bạn có thể nhập email thủ công bên dưới hoặc bấm "Mở bài đăng gốc" để nộp trực tiếp.',
      matchedSkills,
      missingSkills,
      subject,
      emailBody,
      tailoredCvSummary,
    };
  }

  async sendOutreach(userId: string, dto: SendOutreachDto) {
    const job = await this.prisma.job.findUnique({
      where: { id: dto.jobId },
      include: { company: true },
    });
    if (!job || job.status !== JobStatus.PUBLISHED) {
      throw new NotFoundException({
        code: 'JOB_UNAVAILABLE',
        message: 'Tin tuyển dụng không tồn tại hoặc đã đóng.',
      });
    }

    if (dto.cvId) {
      const cv = await this.prisma.cv.findUnique({ where: { id: dto.cvId } });
      if (!cv || cv.userId !== userId) {
        throw new ForbiddenException({
          code: 'CV_OWNERSHIP_REQUIRED',
          message: 'CV đính kèm không thuộc tài khoản của bạn.',
        });
      }
    }

    const composedRecord = [
      `[Gửi tới]: ${dto.recipientEmail}`,
      `[Tiêu đề]: ${dto.subject}`,
      '',
      dto.emailBody.trim(),
      dto.tailoredCvSummary ? `\n---\n${dto.tailoredCvSummary.trim()}` : '',
    ]
      .join('\n')
      .slice(0, 3900);

    const existing = await this.prisma.application.findUnique({
      where: { userId_jobId: { userId, jobId: dto.jobId } },
    });

    const application = existing
      ? await this.prisma.application.update({
          where: { id: existing.id },
          data: {
            cvId: dto.cvId ?? existing.cvId,
            coverLetter: composedRecord,
            status: ApplicationStatus.APPLIED,
          },
          include: {
            job: { include: { company: { select: { id: true, name: true, location: true } } } },
            cv: { select: { id: true, originalFilename: true } },
          },
        })
      : await this.prisma.application.create({
          data: {
            userId,
            jobId: dto.jobId,
            cvId: dto.cvId,
            coverLetter: composedRecord,
            status: ApplicationStatus.APPLIED,
          },
          include: {
            job: { include: { company: { select: { id: true, name: true, location: true } } } },
            cv: { select: { id: true, originalFilename: true } },
          },
        });

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'APPLICATION_OUTREACH_SENT',
        resourceType: 'APPLICATION',
        resourceId: application.id,
        metadata: {
          jobId: dto.jobId,
          recipientEmail: dto.recipientEmail,
          subject: dto.subject,
          deliveryMode: 'LOCAL_OUTBOX',
        },
      },
    });

    const mailtoUrl = `mailto:${encodeURIComponent(dto.recipientEmail)}?subject=${encodeURIComponent(dto.subject)}&body=${encodeURIComponent(dto.emailBody)}`;

    return {
      application,
      deliveryMode: 'LOCAL_OUTBOX',
      recipientEmail: dto.recipientEmail,
      mailtoUrl,
      message:
        'Đã ghi nhận đơn ứng tuyển & bản CV tinh chỉnh vào Theo dõi ứng tuyển! (Môi trường local: bấm nút Mở Email để gửi trực tiếp qua Gmail/Mail cá nhân).',
    };
  }

  async findForJob(jobId: string, user: AuthenticatedUser) {
    const job = await this.prisma.job.findUnique({ where: { id: jobId } });
    if (!job) {
      throw new NotFoundException({ code: 'JOB_NOT_FOUND', message: 'Không tìm thấy tin tuyển dụng.' });
    }
    if (user.role !== Role.ADMIN && job.createdById !== user.id) {
      throw new ForbiddenException({
        code: 'JOB_FORBIDDEN',
        message: 'Bạn không có quyền xem danh sách ứng viên của tin này.',
      });
    }

    return this.prisma.application.findMany({
      where: { jobId },
      orderBy: { appliedAt: 'desc' },
      include: {
        user: { select: { id: true, fullName: true, email: true, candidateProfile: true } },
        cv: { select: { id: true, originalFilename: true, parseStatus: true } },
      },
    });
  }

  async updateStatus(
    applicationId: string,
    user: AuthenticatedUser,
    dto: UpdateApplicationStatusDto,
  ) {
    const application = await this.prisma.application.findUnique({
      where: { id: applicationId },
      include: { job: true },
    });
    if (!application) {
      throw new NotFoundException({
        code: 'APPLICATION_NOT_FOUND',
        message: 'Không tìm thấy hồ sơ ứng tuyển.',
      });
    }

    const isApplicant = application.userId === user.id;
    const isJobOwner = application.job.createdById === user.id;

    if (user.role === Role.CANDIDATE) {
      if (!isApplicant) {
        throw new ForbiddenException({
          code: 'APPLICATION_FORBIDDEN',
          message: 'Bạn không có quyền chỉnh sửa đơn ứng tuyển này.',
        });
      }
      if (dto.status !== ApplicationStatus.WITHDRAWN) {
        throw new BadRequestException({
          code: 'CANDIDATE_ONLY_WITHDRAW',
          message: 'Ứng viên chỉ có thể rút đơn ứng tuyển (WITHDRAWN).',
        });
      }
    } else if (user.role === Role.RECRUITER && !isJobOwner) {
      throw new ForbiddenException({
        code: 'APPLICATION_FORBIDDEN',
        message: 'Bạn chỉ được cập nhật ứng viên thuộc tin tuyển dụng của mình.',
      });
    }

    return this.prisma.application.update({
      where: { id: applicationId },
      data: {
        status: dto.status,
        recruiterNote: user.role !== Role.CANDIDATE ? dto.recruiterNote?.trim() : undefined,
      },
    });
  }
}
