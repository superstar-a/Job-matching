import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccountStatus, Role } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { TokenService } from '../token.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';

describe('Auth & RBAC Guards', () => {
  it('RolesGuard allows when no roles required or role matches, denies otherwise', () => {
    const reflector = { getAllAndOverride: jest.fn() };
    const guard = new RolesGuard(reflector as unknown as Reflector);

    const makeCtx = (role?: Role) =>
      ({
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user: role ? { id: '1', role } : undefined }),
        }),
      }) as unknown as ExecutionContext;

    reflector.getAllAndOverride.mockReturnValueOnce(undefined);
    expect(guard.canActivate(makeCtx(Role.CANDIDATE))).toBe(true);

    reflector.getAllAndOverride.mockReturnValueOnce([Role.ADMIN]);
    expect(guard.canActivate(makeCtx(Role.ADMIN))).toBe(true);

    reflector.getAllAndOverride.mockReturnValueOnce([Role.ADMIN]);
    expect(() => guard.canActivate(makeCtx(Role.CANDIDATE))).toThrow(ForbiddenException);
  });

  it('JwtAuthGuard validates bearer token and active account', async () => {
    const tokenService = { verifyAccessToken: jest.fn() };
    const prisma = { user: { findUnique: jest.fn() } };
    const guard = new JwtAuthGuard(
      tokenService as unknown as TokenService,
      prisma as unknown as PrismaService,
    );

    const makeCtx = (authorization?: string) => {
      const req: Record<string, unknown> = { headers: authorization ? { authorization } : {} };
      return {
        req,
        ctx: {
          switchToHttp: () => ({ getRequest: () => req }),
        } as unknown as ExecutionContext,
      };
    };

    await expect(guard.canActivate(makeCtx().ctx)).rejects.toThrow(UnauthorizedException);

    tokenService.verifyAccessToken.mockReturnValueOnce({
      sub: 'u1',
      email: 'a@b.c',
      role: Role.CANDIDATE,
    });
    prisma.user.findUnique.mockResolvedValueOnce({
      id: 'u1',
      email: 'a@b.c',
      fullName: 'A',
      role: Role.CANDIDATE,
      status: AccountStatus.ACTIVE,
    });
    const ok = makeCtx('Bearer good_token');
    await expect(guard.canActivate(ok.ctx)).resolves.toBe(true);
    expect(ok.req.user).toMatchObject({ id: 'u1', role: Role.CANDIDATE });
  });
});
