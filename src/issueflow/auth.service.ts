import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { Repository } from 'typeorm';
import { AuditAction, RevokedToken, User } from './entities';
import { LoginDto } from './dto';
import { AuditService } from './audit.service';
import { PasswordService } from './password.service';
import { UsersService } from './users.service';

@Injectable()
export class AuthService {
  constructor(
    private jwtService: JwtService,
    @InjectRepository(User) private users: Repository<User>,
    @InjectRepository(RevokedToken)
    private revokedTokens: Repository<RevokedToken>,
    private audit: AuditService,
    private passwords: PasswordService,
    private usersService: UsersService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.users.findOne({
      where: { username: dto.username },
    });
    if (!user || !this.passwords.verify(dto.password, user.passwordHash)) {
      throw new ForbiddenException('Invalid username or password');
    }

    const expiresIn = 3600;
    const accessToken = await this.jwtService.signAsync(
      { sub: user.id, username: user.username, role: user.role },
      { expiresIn },
    );
    await this.audit.record(
      AuditAction.LOGIN,
      'AUTH',
      user.id,
      user.id,
      'USER',
    );
    return { accessToken, tokenType: 'Bearer', expiresIn };
  }

  async logout(token?: string) {
    const accessToken = this.extractBearerToken(token);
    const payload = await this.validateAccessToken(token);
    await this.revokedTokens.upsert(
      {
        tokenHash: this.hashToken(accessToken),
        expiresAt: new Date(payload.exp * 1000),
      },
      ['tokenHash'],
    );
    await this.audit.record(
      AuditAction.LOGOUT,
      'AUTH',
      undefined,
      payload.sub,
      'USER',
    );
  }

  async me(token?: string) {
    const payload = await this.validateAccessToken(token);
    return this.usersService.getUser(payload.sub);
  }

  async validateAccessToken(authHeader?: string) {
    const accessToken = this.extractBearerToken(authHeader);
    try {
      const payload = await this.jwtService.verifyAsync(accessToken);
      const revoked = await this.revokedTokens.findOne({
        where: { tokenHash: this.hashToken(accessToken) },
      });
      if (revoked) throw new UnauthorizedException('Token was revoked');
      return payload;
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid or expired token');
    }
  }

  private extractBearerToken(authHeader?: string) {
    const match = authHeader?.match(/^Bearer\s+(.+)$/i);
    if (!match) throw new UnauthorizedException('Bearer token is required');
    return match[1];
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
}
