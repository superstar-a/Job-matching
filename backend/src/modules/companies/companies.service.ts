import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedUser } from '../auth/types/auth.types';
import { CreateCompanyDto, UpdateCompanyDto } from './dto/company.dto';

export function slugifyCompanyName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80);
}

@Injectable()
export class CompaniesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(ownerId: string, dto: CreateCompanyDto) {
    const baseSlug = slugifyCompanyName(dto.name) || 'company';
    const existing = await this.prisma.company.findUnique({ where: { slug: baseSlug } });
    const slug = existing ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    return this.prisma.company.create({
      data: {
        ownerId,
        name: dto.name.trim(),
        slug,
        website: dto.website?.trim(),
        location: dto.location?.trim(),
        description: dto.description?.trim(),
      },
    });
  }

  async findAll() {
    return this.prisma.company.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { jobs: true } } },
    });
  }

  async findMine(ownerId: string) {
    return this.prisma.company.findMany({
      where: { ownerId },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { jobs: true } } },
    });
  }

  async update(companyId: string, user: AuthenticatedUser, dto: UpdateCompanyDto) {
    const company = await this.prisma.company.findUnique({ where: { id: companyId } });
    if (!company) {
      throw new NotFoundException({ code: 'COMPANY_NOT_FOUND', message: 'Không tìm thấy công ty.' });
    }
    if (user.role !== Role.ADMIN && company.ownerId !== user.id) {
      throw new ForbiddenException({
        code: 'COMPANY_FORBIDDEN',
        message: 'Bạn không có quyền chỉnh sửa công ty này.',
      });
    }

    return this.prisma.company.update({
      where: { id: companyId },
      data: {
        name: dto.name?.trim(),
        website: dto.website?.trim(),
        location: dto.location?.trim(),
        description: dto.description?.trim(),
      },
    });
  }
}
