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
import { CreateApplicationDto, UpdateApplicationStatusDto } from './dto/application.dto';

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
        job: { include: { company: { select: { id: true, name: true, location: true } } } },
        cv: { select: { id: true, originalFilename: true } },
      },
    });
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
