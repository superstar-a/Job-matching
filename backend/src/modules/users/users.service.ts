import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AccountStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async getMyProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        createdAt: true,
        candidateProfile: true,
      },
    });
    if (!user) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'Không tìm thấy người dùng.' });
    }
    return user;
  }

  async updateMyProfile(userId: string, dto: UpdateProfileDto) {
    if (
      dto.expectedSalaryMin !== undefined &&
      dto.expectedSalaryMax !== undefined &&
      dto.expectedSalaryMin > dto.expectedSalaryMax
    ) {
      throw new BadRequestException({
        code: 'INVALID_SALARY_RANGE',
        message: 'Mức lương tối thiểu không được lớn hơn mức lương tối đa.',
      });
    }

    if (dto.fullName !== undefined) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { fullName: dto.fullName.trim() },
      });
    }

    await this.prisma.candidateProfile.upsert({
      where: { userId },
      update: {
        headline: dto.headline,
        yearsExperience: dto.yearsExperience,
        location: dto.location,
        expectedSalaryMin: dto.expectedSalaryMin,
        expectedSalaryMax: dto.expectedSalaryMax,
      },
      create: {
        userId,
        headline: dto.headline,
        yearsExperience: dto.yearsExperience ?? 0,
        location: dto.location,
        expectedSalaryMin: dto.expectedSalaryMin,
        expectedSalaryMax: dto.expectedSalaryMax,
      },
    });

    return this.getMyProfile(userId);
  }

  async listUsers(page = 1, limit = 20) {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(100, Math.max(1, limit));
    const skip = (safePage - 1) * safeLimit;

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        skip,
        take: safeLimit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          status: true,
          createdAt: true,
        },
      }),
      this.prisma.user.count(),
    ]);

    return {
      data: items,
      meta: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  async updateUserStatus(adminId: string, targetUserId: string, status: AccountStatus) {
    if (adminId === targetUserId) {
      throw new BadRequestException({
        code: 'CANNOT_MODIFY_SELF_STATUS',
        message: 'Admin không thể tự khóa tài khoản của chính mình.',
      });
    }

    const existing = await this.prisma.user.findUnique({ where: { id: targetUserId } });
    if (!existing) {
      throw new NotFoundException({ code: 'USER_NOT_FOUND', message: 'Không tìm thấy người dùng.' });
    }

    const updated = await this.prisma.user.update({
      where: { id: targetUserId },
      data: { status },
      select: { id: true, email: true, fullName: true, role: true, status: true },
    });

    if (status === AccountStatus.SUSPENDED) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: targetUserId, isRevoked: false },
        data: { isRevoked: true },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        action: 'ADMIN_USER_STATUS_CHANGED',
        resourceType: 'USER',
        resourceId: targetUserId,
        metadata: { status },
      },
    });

    return updated;
  }
}
