import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCustomerDto } from './dto/create-customer.dto.js';
import { UpdateCustomerDto } from './dto/update-customer.dto.js';

@Injectable()
export class CustomerService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateCustomerDto) {
    // DB sequence default on customer.code set by constraints.sql
    const { rows } = await this.prisma.pool.query(
      `INSERT INTO customer (full_name, phone, email, address, nationality, passport_no, date_of_birth)
       VALUES ($1, $2, $3, $4, $5, $6, $7::date) RETURNING *`,
      [dto.full_name, dto.phone ?? null, dto.email ?? null, dto.address ?? null,
       dto.nationality ?? null, dto.passport_no ?? null, dto.date_of_birth ?? null],
    );
    return rows[0];
  }

  async findAll(page: number, pageSize: number, search?: string) {
    const offset = (page - 1) * pageSize;
    const { rows: countRows } = await this.prisma.pool.query(
      `SELECT COUNT(*)::int AS total FROM customer
       WHERE ($1::text IS NULL OR full_name ILIKE '%' || $1 || '%' OR phone ILIKE '%' || $1 || '%' OR code ILIKE '%' || $1 || '%')`,
      [search ?? null],
    );
    const { rows } = await this.prisma.pool.query(
      `SELECT * FROM customer
       WHERE ($1::text IS NULL OR full_name ILIKE '%' || $1 || '%' OR phone ILIKE '%' || $1 || '%' OR code ILIKE '%' || $1 || '%')
       ORDER BY created_at DESC
       LIMIT $2 OFFSET $3`,
      [search ?? null, pageSize, offset],
    );
    return { items: rows, page, page_size: pageSize, total: countRows[0].total };
  }

  async update(id: string, dto: UpdateCustomerDto) {
    const sets: string[] = [];
    const vals: unknown[] = [];
    if (dto.full_name !== undefined) sets.push(`full_name = $${vals.push(dto.full_name)}`);
    if (dto.phone !== undefined) sets.push(`phone = $${vals.push(dto.phone)}`);
    if (dto.email !== undefined) sets.push(`email = $${vals.push(dto.email)}`);
    if (dto.address !== undefined) sets.push(`address = $${vals.push(dto.address)}`);
    if (dto.nationality !== undefined) sets.push(`nationality = $${vals.push(dto.nationality)}`);
    if (dto.passport_no !== undefined) sets.push(`passport_no = $${vals.push(dto.passport_no)}`);
    if (dto.date_of_birth !== undefined) sets.push(`date_of_birth = $${vals.push(dto.date_of_birth)}::date`);
    if (!sets.length) return this.findById(id);
    sets.push(`updated_at = NOW()`);
    vals.push(id);
    const { rows } = await this.prisma.pool.query(
      `UPDATE customer SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`,
      vals,
    );
    if (!rows[0]) throw new NotFoundException('Customer not found');
    return rows[0];
  }

  async findById(id: string) {
    const { rows } = await this.prisma.pool.query(
      `SELECT * FROM customer WHERE id = $1`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Customer not found');
    return rows[0];
  }
}
