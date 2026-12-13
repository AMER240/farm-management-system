import { Injectable, InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { JwtPayload } from '../common/auth/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { UserCredentialsDto } from '../users/dto/user.dto';
import { toUserResponse, userProfileSelect } from '../users/users.mapper';
import { hashPassword, isLegacyPasswordHash, verifyAgainstDummy, verifyPassword } from './password';

const credentialsSelect = { ...userProfileSelect, passwordHash: true } as const;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(dto: UserCredentialsDto) {
    try {
      const user = await this.prisma.user.findUnique({
        where: { email: dto.email },
        select: credentialsSelect,
      });
      const passwordMatches = user
        ? await verifyPassword(user.passwordHash, dto.password)
        : await verifyAgainstDummy(dto.password);
      if (!user?.isActive || !passwordMatches) {
        throw new UnauthorizedException('Invalid email or password');
      }

      let upgradedHash: string | undefined;
      if (isLegacyPasswordHash(user.passwordHash)) {
        upgradedHash = await hashPassword(dto.password);
        // A concurrent password change must not be overwritten by the legacy upgrade.
        await this.prisma.user.updateMany({
          where: { id: user.id, passwordHash: user.passwordHash, isActive: true },
          data: { passwordHash: upgradedHash },
        });
      }

      const current = await this.prisma.user.findUnique({
        where: { id: user.id, isActive: true },
        select: credentialsSelect,
      });
      if (
        !current ||
        (current.passwordHash !== user.passwordHash &&
          current.passwordHash !== upgradedHash &&
          !(await verifyPassword(current.passwordHash, dto.password)))
      ) {
        throw new UnauthorizedException('Invalid email or password');
      }

      const payload: JwtPayload = { sub: current.id, role: current.role };
      return { accessToken: await this.jwt.signAsync(payload), user: toUserResponse(current) };
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new InternalServerErrorException('Unable to authenticate');
    }
  }

  async me(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id, isActive: true },
      select: userProfileSelect,
    });
    if (!user) throw new UnauthorizedException('Invalid or inactive account');
    return toUserResponse(user);
  }
}
