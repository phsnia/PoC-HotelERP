import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env['JWT_SECRET'] ?? 'secret',
    });
  }

  async validate(payload: { sub: string; username: string; type?: string }) {
    if (payload.type === 'refresh') throw new UnauthorizedException();
    const { rows } = await this.prisma.pool.query<{
      id: string; username: string; full_name: string; active: boolean; roles: string[];
    }>(
      `SELECT u.id, u.username, u.full_name, u.active,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
       FROM "user" u
       LEFT JOIN user_role ur ON ur.user_id = u.id
       LEFT JOIN role r ON r.id = ur.role_id
       WHERE u.id = $1
       GROUP BY u.id`,
      [payload.sub],
    );
    if (!rows[0]?.active) throw new UnauthorizedException();
    return rows[0];
  }
}
