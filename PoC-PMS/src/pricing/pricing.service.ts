import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePricingRuleDto } from './dto/create-pricing-rule.dto.js';
import { PricingModel, type PricingRuleRow } from './pricing.model.js';
import { UpdatePricingRuleDto } from './dto/update-pricing-rule.dto.js';

/** Quản lý pricing rule (CRUD) và tính giá đêm cho reservation. */
@Injectable()
export class PricingService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Danh sách pricing rule có phân trang.
   * @param hotelId - Lọc theo khách sạn. Bỏ qua để lấy tất cả.
   */
  async findAll(page: number, pageSize: number, hotelId?: string) {
    const offset = (page - 1) * pageSize;
    const { rows: countRows } = await this.prisma.pool.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM pricing_rule WHERE ($1::uuid IS NULL OR hotel_id = $1)`,
      [hotelId ?? null],
    );
    const { rows } = await this.prisma.pool.query(
      `SELECT * FROM pricing_rule WHERE ($1::uuid IS NULL OR hotel_id = $1) ORDER BY priority DESC, created_at LIMIT $2 OFFSET $3`,
      [hotelId ?? null, pageSize, offset],
    );
    return { items: rows, page, page_size: pageSize, total: countRows[0]!.total };
  }

  /** Tạo pricing rule mới. Trả về row vừa tạo. */
  async create(dto: CreatePricingRuleDto) {
    const { rows } = await this.prisma.pool.query(
      `INSERT INTO pricing_rule
         (hotel_id, room_type_id, name, description, priority, start_date, end_date,
          apply_mon, apply_tue, apply_wed, apply_thu, apply_fri, apply_sat, apply_sun,
          min_nights, max_nights, adjustment_type, adjustment_value)
       VALUES ($1,$2,$3,$4,$5,$6::date,$7::date,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       RETURNING *`,
      [dto.hotel_id, dto.room_type_id ?? null, dto.name, dto.description ?? null,
       dto.priority ?? 0, dto.start_date, dto.end_date,
       dto.apply_mon ?? false, dto.apply_tue ?? false, dto.apply_wed ?? false,
       dto.apply_thu ?? false, dto.apply_fri ?? false, dto.apply_sat ?? false, dto.apply_sun ?? false,
       dto.min_nights ?? 0, dto.max_nights ?? null, dto.adjustment_type, dto.adjustment_value],
    );
    return rows[0];
  }

  /** Cập nhật một phần pricing rule. Chỉ thay đổi các field được truyền vào. */
  async update(id: string, dto: UpdatePricingRuleDto) {
    const fields = Object.keys(dto) as (keyof UpdatePricingRuleDto)[];
    if (!fields.length) return this.findById(id);
    const sets: string[] = [];
    const vals: unknown[] = [];
    for (const f of fields) {
      const col = f.replace(/([A-Z])/g, '_$1').toLowerCase();
      sets.push(`${col} = $${vals.push((dto as Record<string, unknown>)[f])}`);
    }
    sets.push(`updated_at = NOW()`);
    vals.push(id);
    const { rows } = await this.prisma.pool.query(
      `UPDATE pricing_rule SET ${sets.join(', ')} WHERE id = $${vals.length} RETURNING *`,
      vals,
    );
    if (!rows[0]) throw new NotFoundException('Pricing rule not found');
    return rows[0];
  }

  /** Xóa mềm pricing rule (đặt `active = false`). */
  async remove(id: string) {
    const { rows } = await this.prisma.pool.query(
      `UPDATE pricing_rule SET active = false, updated_at = NOW() WHERE id = $1 RETURNING id`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Pricing rule not found');
    return { deleted: true };
  }

  async calcNightlyRate(
    stayDate: Date,
    roomTypeId: string,
    hotelId: string,
    basePrice: number,
    vatPercent: number,
  ): Promise<{ nightly_rate: number; tax_amount: number }> {
    const dateStr = stayDate.toISOString().split('T')[0]!;
    const calc = await this.loadRules(hotelId, roomTypeId, dateStr, dateStr);
    return calc.calc(stayDate, basePrice, vatPercent);
  }

  /**
   * Load tất cả pricing rule đang active trong khoảng ngày bằng 1 query duy nhất.
   * Trả về {@link PricingModel} để tính giá trong memory.
   *
   * @param hotelId - UUID khách sạn.
   * @param roomTypeId - UUID loại phòng (cũng khớp rule có `room_type_id IS NULL`).
   * @param startDate - Ngày lưu trú đầu tiên (inclusive), `YYYY-MM-DD`.
   * @param endDate - Ngày lưu trú cuối cùng (inclusive), `YYYY-MM-DD`.
   */
  async loadRules(hotelId: string, roomTypeId: string, startDate: string, endDate: string): Promise<PricingModel> {
    const { rows } = await this.prisma.pool.query<PricingRuleRow>(
      `SELECT name, adjustment_type, adjustment_value, start_date::text, end_date::text,
              min_nights, max_nights,
              apply_sun, apply_mon, apply_tue, apply_wed, apply_thu, apply_fri, apply_sat
       FROM pricing_rule
       WHERE hotel_id = $1 AND active = true
         AND start_date <= $3::date AND end_date >= $2::date
         AND (room_type_id = $4 OR room_type_id IS NULL)`,
      [hotelId, startDate, endDate, roomTypeId],
    );
    const totalNights = Math.max(1, Math.round((new Date(endDate).getTime() - new Date(startDate).getTime()) / 86400000));
    return new PricingModel(rows, totalNights);
  }

  async quote(roomTypeId: string, checkIn: string, checkOut: string) {
    const { rows: rtRows } = await this.prisma.pool.query<{ base_price: string; hotel_id: string; vat_percent: string }>(
      `SELECT rt.base_price, rt.hotel_id, h.vat_percent
       FROM room_type rt JOIN hotel h ON h.id = rt.hotel_id
       WHERE rt.id = $1`,
      [roomTypeId],
    );
    if (!rtRows[0]) throw new NotFoundException('Room type not found');
    const rt = rtRows[0];
    const model = await this.loadRules(rt.hotel_id, roomTypeId, checkIn, checkOut);
    return model.quote(checkIn, checkOut, parseFloat(rt.base_price), parseFloat(rt.vat_percent));
  }

  private async findById(id: string) {
    const { rows } = await this.prisma.pool.query(`SELECT * FROM pricing_rule WHERE id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Pricing rule not found');
    return rows[0];
  }
}
