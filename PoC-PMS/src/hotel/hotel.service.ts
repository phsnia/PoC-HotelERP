import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UpdateHotelDto } from './dto/update-hotel.dto.js';

@Injectable()
export class HotelService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const { rows } = await this.prisma.pool.query(
      `SELECT id, code, name, phone, email, address, timezone, currency_code, vat_percent, created_at
       FROM hotel ORDER BY name`,
    );
    return rows;
  }

  async update(dto: UpdateHotelDto) {
    const sets: string[] = [];
    const vals: unknown[] = [];
    if (dto.name !== undefined) sets.push(`name = $${vals.push(dto.name)}`);
    if (dto.phone !== undefined) sets.push(`phone = $${vals.push(dto.phone)}`);
    if (dto.email !== undefined) sets.push(`email = $${vals.push(dto.email)}`);
    if (dto.address !== undefined) sets.push(`address = $${vals.push(dto.address)}`);
    if (dto.timezone !== undefined) sets.push(`timezone = $${vals.push(dto.timezone)}`);
    if (dto.currency_code !== undefined) sets.push(`currency_code = $${vals.push(dto.currency_code)}`);
    if (dto.vat_percent !== undefined) sets.push(`vat_percent = $${vals.push(dto.vat_percent)}`);
    if (!sets.length) return (await this.findAll())[0];
    sets.push(`updated_at = NOW()`);
    const { rows } = await this.prisma.pool.query(
      `UPDATE hotel SET ${sets.join(', ')} WHERE id = (SELECT id FROM hotel LIMIT 1) RETURNING *`,
      vals,
    );
    if (!rows[0]) throw new NotFoundException('Hotel not found');
    return rows[0];
  }
}
