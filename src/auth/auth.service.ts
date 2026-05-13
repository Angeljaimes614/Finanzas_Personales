import {
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomBytes, createHash } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { JwtPayload } from './strategies/jwt.strategy';

const BCRYPT_ROUNDS = 10;

export interface AuthContext {
  ip?: string;
  userAgent?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: string;
  refreshTokenExpiresAt: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly accessTtl: string;
  private readonly refreshTtlDays: number;
  private readonly devUserId: string;
  private readonly isDev: boolean;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
    config: ConfigService,
  ) {
    this.accessTtl = config.get<string>('JWT_ACCESS_TTL', '15m');
    this.refreshTtlDays = Number(config.get<string>('JWT_REFRESH_TTL_DAYS', '30'));
    this.devUserId = config.get<string>(
      'DEV_DEFAULT_USER_ID',
      '00000000-0000-0000-0000-000000000001',
    );
    this.isDev = config.get<string>('NODE_ENV', 'development') === 'development';
  }

  // ---------- registration ----------

  async register(email: string, password: string, name: string | undefined, ctx: AuthContext) {
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      await this.audit.log({ action: 'auth.register', status: 'fail', ip: ctx.ip, userAgent: ctx.userAgent, metadata: { reason: 'duplicate_email' } });
      throw new ConflictException('Ya existe una cuenta con ese email');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    const user = await this.prisma.user.create({
      data: { email, passwordHash, name: name ?? null, roles: ['USER'] },
    });

    const tokens = await this.issueTokens(user.id, user.email, user.roles, ctx);
    await this.audit.log({
      action: 'auth.register',
      status: 'ok',
      userId: user.id,
      ip: ctx.ip,
      userAgent: ctx.userAgent,
    });

    return {
      user: this.publicUser(user),
      ...tokens,
    };
  }

  // ---------- login ----------

  async login(email: string, password: string, ctx: AuthContext) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.passwordHash) {
      await this.audit.log({ action: 'auth.login', status: 'fail', ip: ctx.ip, userAgent: ctx.userAgent, metadata: { email, reason: 'no_user' } });
      throw new UnauthorizedException('Credenciales inválidas');
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      await this.audit.log({ action: 'auth.login', status: 'fail', userId: user.id, ip: ctx.ip, userAgent: ctx.userAgent, metadata: { reason: 'bad_password' } });
      throw new UnauthorizedException('Credenciales inválidas');
    }

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const tokens = await this.issueTokens(user.id, user.email, user.roles, ctx);
    await this.audit.log({ action: 'auth.login', status: 'ok', userId: user.id, ip: ctx.ip, userAgent: ctx.userAgent });

    return { user: this.publicUser(user), ...tokens };
  }

  // ---------- dev-login ----------

  /** Login automático del usuario de desarrollo. Sólo permitido en NODE_ENV=development. */
  async devLogin(ctx: AuthContext) {
    if (!this.isDev) {
      throw new UnauthorizedException('dev-login deshabilitado fuera de desarrollo');
    }
    let user = await this.prisma.user.findUnique({ where: { id: this.devUserId } });
    if (!user) {
      user = await this.prisma.user.create({
        data: { id: this.devUserId, name: 'Usuario de prueba', roles: ['USER', 'ADMIN'] },
      });
    } else if (!user.roles.includes('ADMIN')) {
      // Asegurar que el usuario de dev tiene rol ADMIN para poder probar la Función 9 luego.
      user = await this.prisma.user.update({
        where: { id: this.devUserId },
        data: { roles: Array.from(new Set([...user.roles, 'ADMIN'])) },
      });
    }
    const tokens = await this.issueTokens(user.id, user.email, user.roles, ctx);
    await this.audit.log({ action: 'auth.dev-login', status: 'ok', userId: user.id, ip: ctx.ip, userAgent: ctx.userAgent });
    return { user: this.publicUser(user), ...tokens };
  }

  // ---------- refresh ----------

  async refresh(refreshToken: string, ctx: AuthContext) {
    const tokenHash = this.hashToken(refreshToken);
    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!record || record.revoked || record.expiresAt < new Date()) {
      await this.audit.log({ action: 'auth.refresh', status: 'fail', ip: ctx.ip, userAgent: ctx.userAgent, metadata: { reason: !record ? 'unknown' : record.revoked ? 'revoked' : 'expired' } });
      throw new UnauthorizedException('Refresh token inválido');
    }
    const user = record.user;
    const accessToken = this.signAccess({ sub: user.id, email: user.email, roles: user.roles });
    await this.audit.log({ action: 'auth.refresh', status: 'ok', userId: user.id, ip: ctx.ip, userAgent: ctx.userAgent });
    return { accessToken, accessTokenExpiresIn: this.accessTtl };
  }

  // ---------- logout ----------

  async logout(refreshToken: string, ctx: AuthContext) {
    const tokenHash = this.hashToken(refreshToken);
    const record = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (record && !record.revoked) {
      await this.prisma.refreshToken.update({
        where: { id: record.id },
        data: { revoked: true, revokedAt: new Date() },
      });
      await this.audit.log({ action: 'auth.logout', status: 'ok', userId: record.userId, ip: ctx.ip, userAgent: ctx.userAgent });
    }
    return { ok: true };
  }

  // ---------- helpers ----------

  private async issueTokens(
    userId: string,
    email: string | null,
    roles: string[],
    ctx: AuthContext,
  ): Promise<AuthTokens> {
    const accessToken = this.signAccess({ sub: userId, email, roles });
    const refreshTokenRaw = randomBytes(48).toString('hex');
    const tokenHash = this.hashToken(refreshTokenRaw);
    const expiresAt = new Date(Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: { userId, tokenHash, expiresAt, ip: ctx.ip ?? null, userAgent: ctx.userAgent ?? null },
    });

    return {
      accessToken,
      refreshToken: refreshTokenRaw,
      accessTokenExpiresIn: this.accessTtl,
      refreshTokenExpiresAt: expiresAt.toISOString(),
    };
  }

  private signAccess(payload: JwtPayload): string {
    // expiresIn admite "15m", "1h", etc. — la firma de @nestjs/jwt v11 es estricta, casteamos.
    return this.jwt.sign(payload, { expiresIn: this.accessTtl as unknown as number });
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private publicUser(u: { id: string; email: string | null; name: string | null; roles: string[] }) {
    return { id: u.id, email: u.email, name: u.name, roles: u.roles };
  }
}
