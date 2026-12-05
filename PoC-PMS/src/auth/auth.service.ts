import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { compare } from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service.js';

function parseTtlSeconds(ttl: string): number {
  const m = ttl.match(/^(\d+)(s|m|h|d)$/);
  if (!m) return 900;
  const n = parseInt(m[1]!, 10);
  return n * ({ s: 1, m: 60, h: 3600, d: 86400 }[m[2]!] ?? 60);
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(username: string, password: string) {
    const { rows } = await this.prisma.pool.query<{
      id: string; username: string; password_hash: string;
      full_name: string; active: boolean; roles: string[];
    }>(
      `SELECT u.id, u.username, u.password_hash, u.full_name, u.active,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
       FROM "user" u
       LEFT JOIN user_role ur ON ur.user_id = u.id
       LEFT JOIN role r ON r.id = ur.role_id
       WHERE u.username = $1
       GROUP BY u.id`,
      [username],
    );
    const user = rows[0];
    if (!user?.active) throw new UnauthorizedException('Invalid credentials');
    if (!(await compare(password, user.password_hash))) throw new UnauthorizedException('Invalid credentials');

    const payload = { sub: user.id, username: user.username, roles: user.roles };
    const accessTtl = process.env['JWT_ACCESS_TTL'] ?? '15m';
    return {
      access_token: this.jwt.sign(payload),
      refresh_token: this.jwt.sign(
        { ...payload, type: 'refresh' },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        { expiresIn: (process.env['JWT_REFRESH_TTL'] ?? '7d') as any },
      ),
      expires_in: parseTtlSeconds(accessTtl),
      user: { id: user.id, username: user.username, full_name: user.full_name, roles: user.roles },
    };
  }

  async me(userId: string) {
    const { rows } = await this.prisma.pool.query(
      `SELECT u.id, u.username, u.full_name, u.email, u.phone, u.active, u.created_at,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
       FROM "user" u
       LEFT JOIN user_role ur ON ur.user_id = u.id
       LEFT JOIN role r ON r.id = ur.role_id
       WHERE u.id = $1 GROUP BY u.id`,
      [userId],
    );
    if (!rows[0]) throw new NotFoundException('User not found');
    return rows[0];
  }

  refresh(token: string) {
    try {
      const payload = this.jwt.verify<{ sub: string; username: string; roles: string[]; type?: string }>(token);
      if (payload.type !== 'refresh') throw new UnauthorizedException();
      return { access_token: this.jwt.sign({ sub: payload.sub, username: payload.username, roles: payload.roles }) };
    } catch {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }
}
