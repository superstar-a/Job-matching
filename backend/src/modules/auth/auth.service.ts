import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { AccountStatus, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { TokenService } from './token.service';
import type { AuthenticatedUser, JwtPayload } from './types/auth.types';

export interface AuthTokenResult {
  accessToken: string;
  refreshToken: string;
  user: AuthenticatedUser;
}

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

const BCRYPT_ROUNDS = 10;
const REFRESH_TTL_DAYS = 7;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokenService: TokenService,
  ) {}

  async register(dto: RegisterDto, meta: RequestMeta = {}): Promise<AuthTokenResult> {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });

    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'Email này đã được đăng ký.',
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    const role = dto.role === Role.RECRUITER ? Role.RECRUITER : Role.CANDIDATE;

    const user = await this.prisma.user.create({
      data: {
        email,
        fullName: dto.fullName.trim(),
        passwordHash,
        role,
        ...(role === Role.CANDIDATE ? { candidateProfile: { create: {} } } : {}),
      },
      select: { id: true, email: true, fullName: true, role: true },
    });

    await this.writeAudit(user.id, 'USER_REGISTERED', meta.ipAddress, { role });

    return this.issueTokenPair(user, meta);
  }

  async login(dto: LoginDto, meta: RequestMeta = {}): Promise<AuthTokenResult> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (!user) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Email hoặc mật khẩu không chính xác.',
      });
    }

    if (user.status !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException({
        code: 'ACCOUNT_SUSPENDED',
        message: 'Tài khoản của bạn đã bị tạm khóa.',
      });
    }

    const passwordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordValid) {
      await this.writeAudit(user.id, 'LOGIN_FAILED', meta.ipAddress);
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Email hoặc mật khẩu không chính xác.',
      });
    }

    await this.writeAudit(user.id, 'LOGIN_SUCCESS', meta.ipAddress);

    return this.issueTokenPair(
      { id: user.id, email: user.email, fullName: user.fullName, role: user.role },
      meta,
    );
  }

  async refresh(
    rawRefreshToken: string | undefined,
    meta: RequestMeta = {},
  ): Promise<AuthTokenResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException({
        code: 'MISSING_REFRESH_TOKEN',
        message: 'Thiếu refresh token.',
      });
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: { select: { id: true, email: true, fullName: true, role: true, status: true } },
      },
    });

    if (!stored) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token không hợp lệ.',
      });
    }

    // Reuse detection: if a previously rotated/revoked token is replayed, revoke all user sessions
    if (stored.isRevoked) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: stored.userId, isRevoked: false },
        data: { isRevoked: true },
      });
      await this.writeAudit(stored.userId, 'REFRESH_TOKEN_REUSE_DETECTED', meta.ipAddress);
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_REUSED',
        message: 'Phát hiện bất thường phiên đăng nhập. Vui lòng đăng nhập lại.',
      });
    }

    if (stored.expiresAt < new Date() || stored.user.status !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_EXPIRED',
        message: 'Phiên đăng nhập đã hết hạn.',
      });
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { isRevoked: true },
    });

    return this.issueTokenPair(
      {
        id: stored.user.id,
        email: stored.user.email,
        fullName: stored.user.fullName,
        role: stored.user.role,
      },
      meta,
    );
  }

  async logout(
    rawRefreshToken: string | undefined,
    userId?: string,
    ipAddress?: string,
  ): Promise<void> {
    if (rawRefreshToken) {
      const tokenHash = this.hashToken(rawRefreshToken);
      await this.prisma.refreshToken.updateMany({
        where: { tokenHash, isRevoked: false },
        data: { isRevoked: true },
      });
    }
    if (userId) {
      await this.writeAudit(userId, 'LOGOUT', ipAddress);
    }
  }

  async getMe(userId: string) {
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
      throw new UnauthorizedException({
        code: 'USER_NOT_FOUND',
        message: 'Tài khoản không tồn tại.',
      });
    }
    return user;
  }

  private async issueTokenPair(
    user: AuthenticatedUser,
    meta: RequestMeta,
  ): Promise<AuthTokenResult> {
    const payload: JwtPayload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = this.tokenService.signAccessToken(payload);

    const refreshToken = randomBytes(48).toString('hex');
    const tokenHash = this.hashToken(refreshToken);
    const expiresAt = new Date(Date.now() + REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        userAgent: meta.userAgent?.slice(0, 500),
        ipAddress: meta.ipAddress?.slice(0, 64),
        expiresAt,
      },
    });

    return { accessToken, refreshToken, user };
  }

  private hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  private async writeAudit(
    userId: string,
    action: string,
    ipAddress?: string,
    metadata?: Record<string, string | number | boolean>,
  ): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        userId,
        action,
        resourceType: 'AUTH',
        resourceId: userId,
        ipAddress: ipAddress?.slice(0, 64),
        ...(metadata ? { metadata } : {}),
      },
    });
  }
}
