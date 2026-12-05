import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateRoomDto } from './dto/create-room.dto.js';
import { CreateRoomTypeDto } from './dto/create-room-type.dto.js';
import { UpdateRoomDto } from './dto/update-room.dto.js';
import { UpdateRoomStatusDto } from './dto/update-room-status.dto.js';
import { UpdateRoomTypeDto } from './dto/update-room-type.dto.js';

@Injectable()
export class RoomService {
  constructor(private readonly prisma: PrismaService) {}

  async findAllRoomTypes(hotelId?: string) {
    const { rows } = await this.prisma.pool.query(
      `SELECT rt.*, h.name AS hotel_name
       FROM room_type rt JOIN hotel h ON h.id = rt.hotel_id
       WHERE ($1::uuid IS NULL OR rt.hotel_id = $1) AND rt.active = true
       ORDER BY rt.hotel_id, rt.code`,
      [hotelId ?? null],
    );
    return rows;
  }

  async createRoomType(dto: CreateRoomTypeDto) {
    const { rows } = await this.prisma.pool.query(
      `INSERT INTO room_type (hotel_id, code, name, capacity, base_price, hourly_block_hours, hourly_block_price, hourly_extra_price, active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [dto.hotel_id, dto.code, dto.name, dto.capacity, dto.base_price, dto.hourly_block_hours ?? 2, dto.hourly_block_price ?? null, dto.hourly_extra_price ?? null, dto.active ?? true],
    );
    return rows[0];
  }

  async updateRoomType(id: string, dto: UpdateRoomTypeDto) {
    const sets: string[] = [];
    const vals: unknown[] = [];
    if (dto.name !== undefined) { sets.push(`name = $${vals.push(dto.name)}`); }
    if (dto.capacity !== undefined) { sets.push(`capacity = $${vals.push(dto.capacity)}`); }
    if (dto.base_price !== undefined) { sets.push(`base_price = $${vals.push(dto.base_price)}`); }
    if (dto.hourly_block_hours !== undefined) { sets.push(`hourly_block_hours = $${vals.push(dto.hourly_block_hours)}`); }
    if (dto.hourly_block_price !== undefined) { sets.push(`hourly_block_price = $${vals.push(dto.hourly_block_price)}`); }
    if (dto.hourly_extra_price !== undefined) { sets.push(`hourly_extra_price = $${vals.push(dto.hourly_extra_price)}`); }
    if (dto.active !== undefined) { sets.push(`active = $${vals.push(dto.active)}`); }
    if (!sets.length) throw new NotFoundException('Nothing to update');
    sets.push(`updated_at = NOW()`);
    vals.push(id);
    const { rows } = await this.prisma.pool.query(
      `UPDATE room_type SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`,
      vals,
    );
    if (!rows[0]) throw new NotFoundException('Room type not found');
    return rows[0];
  }

  async createRoom(dto: CreateRoomDto) {
    const { rows } = await this.prisma.pool.query(
      `INSERT INTO room (hotel_id, room_type_id, room_number, floor)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [dto.hotel_id, dto.room_type_id, dto.room_number, dto.floor ?? null],
    );
    return rows[0];
  }

  async updateRoom(id: string, dto: UpdateRoomDto) {
    const sets: string[] = [];
    const vals: unknown[] = [];
    if (dto.room_type_id !== undefined) sets.push(`room_type_id = $${vals.push(dto.room_type_id)}`);
    if (dto.room_number !== undefined) sets.push(`room_number = $${vals.push(dto.room_number)}`);
    if (dto.floor !== undefined) sets.push(`floor = $${vals.push(dto.floor)}`);
    if (dto.active !== undefined) sets.push(`active = $${vals.push(dto.active)}`);
    if (!sets.length) return this.findRoomById(id);
    sets.push(`updated_at = NOW()`);
    vals.push(id);
    const { rows } = await this.prisma.pool.query(
      `UPDATE room SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`,
      vals,
    );
    if (!rows[0]) throw new NotFoundException('Room not found');
    return rows[0];
  }

  async findAllRooms(hotelId?: string, status?: string) {
    const { rows } = await this.prisma.pool.query(
      `SELECT r.*, rt.name AS room_type_name, rt.base_price, rt.capacity
       FROM room r JOIN room_type rt ON rt.id = r.room_type_id
       WHERE ($1::uuid IS NULL OR r.hotel_id = $1)
         AND ($2::text IS NULL OR r.status = $2)
         AND r.active = true
       ORDER BY r.floor, r.room_number`,
      [hotelId ?? null, status ?? null],
    );
    return rows;
  }

  async findRoomById(id: string) {
    const { rows } = await this.prisma.pool.query(
      `SELECT r.*, rt.name AS room_type_name, rt.base_price, rt.capacity
       FROM room r JOIN room_type rt ON rt.id = r.room_type_id
       WHERE r.id = $1`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Room not found');
    return rows[0];
  }

  async findAvailability(checkIn: string, checkOut: string, hotelId?: string) {
    const { rows } = await this.prisma.pool.query(
      `SELECT r.*, rt.name AS room_type_name, rt.base_price, rt.capacity
       FROM room r
       JOIN room_type rt ON rt.id = r.room_type_id
       WHERE r.active = true AND r.status = 'AVAILABLE'
         AND ($3::uuid IS NULL OR r.hotel_id = $3)
         AND r.id NOT IN (
           SELECT DISTINCT rr.room_id FROM reservation_room rr
           JOIN reservation res ON res.id = rr.reservation_id
           WHERE rr.is_active = true AND rr.room_id IS NOT NULL
             AND res.status IN ('CONFIRMED','CHECKED_IN')
             AND rr.stay_date >= $1::date AND rr.stay_date < $2::date
         )
       ORDER BY r.floor, r.room_number`,
      [checkIn, checkOut, hotelId ?? null],
    );
    return rows;
  }

  async findHousekeepingRooms(hotelId?: string) {
    const { rows } = await this.prisma.pool.query(
      `SELECT r.*, rt.name AS room_type_name
       FROM room r JOIN room_type rt ON rt.id = r.room_type_id
       WHERE r.status = 'CLEANING' AND r.active = true
         AND ($1::uuid IS NULL OR r.hotel_id = $1)
       ORDER BY r.floor, r.room_number`,
      [hotelId ?? null],
    );
    return rows;
  }

  async completeClean(id: string) {
    const { rows } = await this.prisma.pool.query(
      `UPDATE room SET status = 'AVAILABLE', updated_at = NOW()
       WHERE id = $1 AND status = 'CLEANING' RETURNING *`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Room not found or not in CLEANING status');
    return rows[0];
  }

  async updateRoomStatus(id: string, dto: UpdateRoomStatusDto) {
    const { rows } = await this.prisma.pool.query(
      `UPDATE room
       SET status = $1,
           maintenance_note = COALESCE($2, maintenance_note),
           updated_at = NOW()
       WHERE id = $3 AND active = true RETURNING *`,
      [dto.status, dto.maintenance_note ?? null, id],
    );
    if (!rows[0]) throw new NotFoundException('Room not found');
    return rows[0];
  }
}
