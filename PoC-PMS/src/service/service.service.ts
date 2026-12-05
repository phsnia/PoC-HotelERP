import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateServiceDto } from './dto/create-service.dto.js';
import { UpdateServiceDto } from './dto/update-service.dto.js';

@Injectable()
export class ServiceService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const { rows } = await this.prisma.pool.query(
      `SELECT * FROM service WHERE active = true ORDER BY name`,
    );
    return rows;
  }

  async create(dto: CreateServiceDto) {
    const { rows } = await this.prisma.pool.query(
      `INSERT INTO service (code, name, price, tax_percent, active)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [dto.code, dto.name, dto.price, dto.tax_percent ?? 0, dto.active ?? true],
    );
    return rows[0];
  }

  async update(id: string, dto: UpdateServiceDto) {
    const sets: string[] = [];
    const vals: unknown[] = [];
    if (dto.name !== undefined) sets.push(`name = $${vals.push(dto.name)}`);
    if (dto.price !== undefined) sets.push(`price = $${vals.push(dto.price)}`);
    if (dto.tax_percent !== undefined) sets.push(`tax_percent = $${vals.push(dto.tax_percent)}`);
    if (dto.active !== undefined) sets.push(`active = $${vals.push(dto.active)}`);
    if (!sets.length) return this.findById(id);
    sets.push(`updated_at = NOW()`);
    vals.push(id);
    const { rows } = await this.prisma.pool.query(
      `UPDATE service SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`,
      vals,
    );
    if (!rows[0]) throw new NotFoundException('Service not found');
    return rows[0];
  }

  private async findById(id: string) {
    const { rows } = await this.prisma.pool.query(`SELECT * FROM service WHERE id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Service not found');
    return rows[0];
  }
}
