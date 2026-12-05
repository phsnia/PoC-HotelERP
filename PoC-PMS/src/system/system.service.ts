import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { hash } from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';

@Injectable()
export class SystemService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllUsers(page: number, pageSize: number) {
    const offset = (page - 1) * pageSize;
    const { rows: countRows } = await this.prisma.pool.query(
      `SELECT COUNT(*)::int AS total FROM "user"`,
    );
    const { rows } = await this.prisma.pool.query(
      `SELECT u.id, u.username, u.full_name, u.email, u.phone, u.active, u.created_at,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
       FROM "user" u
       LEFT JOIN user_role ur ON ur.user_id = u.id
       LEFT JOIN role r ON r.id = ur.role_id
       GROUP BY u.id ORDER BY u.created_at
       LIMIT $1 OFFSET $2`,
      [pageSize, offset],
    );
    return { items: rows, page, page_size: pageSize, total: countRows[0].total };
  }

  async createUser(dto: CreateUserDto) {
    const { rows: existing } = await this.prisma.pool.query(
      `SELECT id FROM "user" WHERE username = $1`, [dto.username],
    );
    if (existing[0]) throw new ConflictException('Username already exists');

    const passwordHash = await hash(dto.password, 10);
    const { rows } = await this.prisma.pool.query(
      `INSERT INTO "user" (username, password_hash, full_name, email, phone)
       VALUES ($1,$2,$3,$4,$5) RETURNING id, username, full_name, email, phone, active, created_at`,
      [dto.username, passwordHash, dto.full_name, dto.email ?? null, dto.phone ?? null],
    );
    const user = rows[0];

    if (dto.roles?.length) {
      await this.assignRoles(user.id, dto.roles);
    }
    return this.findUserById(user.id);
  }

  async updateUser(id: string, dto: UpdateUserDto) {
    const sets: string[] = [];
    const vals: unknown[] = [];
    if (dto.full_name !== undefined) sets.push(`full_name = $${vals.push(dto.full_name)}`);
    if (dto.email !== undefined) sets.push(`email = $${vals.push(dto.email)}`);
    if (dto.phone !== undefined) sets.push(`phone = $${vals.push(dto.phone)}`);
    if (dto.active !== undefined) sets.push(`active = $${vals.push(dto.active)}`);
    if (dto.password) {
      const h = await hash(dto.password, 10);
      sets.push(`password_hash = $${vals.push(h)}`);
    }
    if (sets.length) {
      sets.push(`updated_at = NOW()`);
      vals.push(id);
      const { rows } = await this.prisma.pool.query(
        `UPDATE "user" SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING id`,
        vals,
      );
      if (!rows[0]) throw new NotFoundException('User not found');
    }
    if (dto.roles !== undefined) {
      await this.prisma.pool.query(`DELETE FROM user_role WHERE user_id = $1`, [id]);
      if (dto.roles.length) await this.assignRoles(id, dto.roles);
    }
    return this.findUserById(id);
  }

  async findAuditLogs(page: number, pageSize: number, recordType?: string, recordId?: string) {
    const offset = (page - 1) * pageSize;
    const { rows: countRows } = await this.prisma.pool.query(
      `SELECT COUNT(*)::int AS total FROM audit_log
       WHERE ($1::text IS NULL OR record_type = $1) AND ($2::uuid IS NULL OR record_id = $2)`,
      [recordType ?? null, recordId ?? null],
    );
    const { rows } = await this.prisma.pool.query(
      `SELECT al.*, u.username AS changed_by_username
       FROM audit_log al JOIN "user" u ON u.id = al.changed_by
       WHERE ($1::text IS NULL OR al.record_type = $1)
         AND ($2::uuid IS NULL OR al.record_id = $2)
       ORDER BY al.changed_at DESC
       LIMIT $3 OFFSET $4`,
      [recordType ?? null, recordId ?? null, pageSize, offset],
    );
    return { items: rows, page, page_size: pageSize, total: countRows[0].total };
  }

  private async findUserById(id: string) {
    const { rows } = await this.prisma.pool.query(
      `SELECT u.id, u.username, u.full_name, u.email, u.phone, u.active, u.created_at,
              COALESCE(array_agg(r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
       FROM "user" u
       LEFT JOIN user_role ur ON ur.user_id = u.id
       LEFT JOIN role r ON r.id = ur.role_id
       WHERE u.id = $1 GROUP BY u.id`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('User not found');
    return rows[0];
  }

  private async assignRoles(userId: string, roleCodes: string[]) {
    for (const code of roleCodes) {
      await this.prisma.pool.query(
        `INSERT INTO user_role (user_id, role_id)
         SELECT $1, id FROM role WHERE code = $2
         ON CONFLICT DO NOTHING`,
        [userId, code],
      );
    }
  }
}
