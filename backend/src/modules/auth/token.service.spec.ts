import { ConfigService } from '@nestjs/config';
import { Role } from '@prisma/client';
import { TokenService } from './token.service';

describe('TokenService', () => {
  it('signs and verifies JWT access token', () => {
    const configMock = {
      getOrThrow: jest.fn(() => 'super_secret_unit_test_key_32chars'),
      get: jest.fn((_k: string, def: string) => def),
    };
    const tokenService = new TokenService(configMock as unknown as ConfigService);
    const token = tokenService.signAccessToken({
      sub: 'user-123',
      email: 'a@b.c',
      role: Role.CANDIDATE,
    });
    const decoded = tokenService.verifyAccessToken(token);
    expect(decoded).toMatchObject({ sub: 'user-123', email: 'a@b.c', role: Role.CANDIDATE });
  });
});
