import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { AccountStatus, Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from './auth.service';
import { TokenService } from './token.service';

describe('AuthService', () => {
  const prismaMock = {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    refreshToken: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
  };

  const tokenMock = {
    signAccessToken: jest.fn(() => 'signed_access_jwt'),
  };

  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(
      prismaMock as unknown as PrismaService,
      tokenMock as unknown as TokenService,
    );
  });

  it('registers a new CANDIDATE and returns token pair', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockResolvedValue({
      id: 'user-1',
      email: 'a@test.com',
      fullName: 'User A',
      role: Role.CANDIDATE,
    });

    const result = await service.register({
      email: 'A@Test.com',
      fullName: 'User A',
      password: 'Password123!',
    });

    expect(result.accessToken).toBe('signed_access_jwt');
    expect(result.refreshToken).toHaveLength(96);
    expect(prismaMock.refreshToken.create).toHaveBeenCalledTimes(1);
    expect(prismaMock.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it('throws ConflictException when email already exists', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'existing' });
    await expect(
      service.register({ email: 'dup@test.com', fullName: 'Dup', password: 'Password123!' }),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects login when password is wrong or user is suspended', async () => {
    const hash = await bcrypt.hash('Correct123!', 4);
    prismaMock.user.findUnique.mockResolvedValueOnce({
      id: 'u1',
      email: 'u1@test.com',
      fullName: 'U1',
      role: Role.CANDIDATE,
      status: AccountStatus.SUSPENDED,
      passwordHash: hash,
    });
    await expect(
      service.login({ email: 'u1@test.com', password: 'Correct123!' }),
    ).rejects.toThrow(UnauthorizedException);

    prismaMock.user.findUnique.mockResolvedValueOnce({
      id: 'u1',
      email: 'u1@test.com',
      fullName: 'U1',
      role: Role.CANDIDATE,
      status: AccountStatus.ACTIVE,
      passwordHash: hash,
    });
    await expect(
      service.login({ email: 'u1@test.com', password: 'WrongPassword' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('revokes all sessions when a previously revoked refresh token is reused', async () => {
    prismaMock.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1',
      userId: 'u1',
      isRevoked: true,
      expiresAt: new Date(Date.now() + 60000),
      user: {
        id: 'u1',
        email: 'u1@test.com',
        fullName: 'U1',
        role: Role.CANDIDATE,
        status: AccountStatus.ACTIVE,
      },
    });

    await expect(service.refresh('replayed_token')).rejects.toThrow(UnauthorizedException);
    expect(prismaMock.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', isRevoked: false },
      data: { isRevoked: true },
    });
  });

  it('rotates valid refresh token and revokes on logout', async () => {
    prismaMock.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-2',
      userId: 'u1',
      isRevoked: false,
      expiresAt: new Date(Date.now() + 60000),
      user: {
        id: 'u1',
        email: 'u1@test.com',
        fullName: 'U1',
        role: Role.CANDIDATE,
        status: AccountStatus.ACTIVE,
      },
    });

    const refreshed = await service.refresh('valid_token');
    expect(refreshed.accessToken).toBe('signed_access_jwt');
    expect(prismaMock.refreshToken.update).toHaveBeenCalledWith({
      where: { id: 'rt-2' },
      data: { isRevoked: true },
    });

    await service.logout('valid_token', 'u1', '127.0.0.1');
    expect(prismaMock.refreshToken.updateMany).toHaveBeenCalled();
  });

  it('getMe returns user or throws UnauthorizedException', async () => {
    prismaMock.user.findUnique.mockResolvedValueOnce({ id: 'u1', email: 'u1@test.com' });
    await expect(service.getMe('u1')).resolves.toEqual({ id: 'u1', email: 'u1@test.com' });

    prismaMock.user.findUnique.mockResolvedValueOnce(null);
    await expect(service.getMe('missing')).rejects.toThrow(UnauthorizedException);
  });
});
