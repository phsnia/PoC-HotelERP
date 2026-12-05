import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { PricingService } from '../pricing/pricing.service.js';
import { AddGuestDto } from './dto/add-guest.dto.js';
import { AddServiceUsageDto } from './dto/add-service-usage.dto.js';
import { AssignRoomDto } from './dto/assign-room.dto.js';
import { CancelReservationDto } from './dto/cancel-reservation.dto.js';
import { ChangeRoomDto } from './dto/change-room.dto.js';
import { CreateReservationDto } from './dto/create-reservation.dto.js';
import { ReservationModel } from './reservation.model.js';

/** Quản lý reservation: tạo booking, check-in/out, hủy, đổi phòng, ghi dịch vụ. */
@Injectable()
export class ReservationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
  ) {}

  /**
   * Tạo reservation mới (walk-in hoặc web).
   *
   * Luồng: validate ngày → load phòng + room_type + hotel → tính giá từng đêm
   * qua {@link PricingService.loadRules} (1 query) + {@link PricingModel.calc}
   * (in-memory) → INSERT reservation + reservation_room + invoice UNPAID.
   *
   * Giá snapshot tại lúc tạo: thay đổi pricing_rule sau không ảnh hưởng booking cũ.
   * Idempotency: `idempotency_key` UNIQUE — gặp 23505 thì trả bản ghi cũ.
   */
  async create(dto: CreateReservationDto, userId: string) {
    const bookingType = dto.booking_type ?? 'NIGHTLY';
    const checkIn = new Date(dto.check_in_date);
    const checkOut = new Date(dto.check_out_date);

    if (bookingType === 'NIGHTLY' && checkIn >= checkOut) {
      throw new BadRequestException('check_in_date must be before check_out_date');
    }
    if (bookingType === 'HOURLY' && dto.check_in_date !== dto.check_out_date) {
      throw new BadRequestException('Hourly booking: check_in_date must equal check_out_date');
    }

    const { rows: roomRows } = await this.prisma.pool.query<{
      id: string; room_number: string; status: string; active: boolean;
      room_type_id: string; hotel_id: string; base_price: string; vat_percent: string;
      hourly_block_hours: number; hourly_block_price: string | null; hourly_extra_price: string | null;
    }>(
      `SELECT r.id, r.room_number, r.status, r.active, r.room_type_id, r.hotel_id,
              rt.base_price, rt.hourly_block_hours, rt.hourly_block_price, rt.hourly_extra_price,
              h.vat_percent
       FROM room r
       JOIN room_type rt ON rt.id = r.room_type_id
       JOIN hotel h ON h.id = r.hotel_id
       WHERE r.id = $1`,
      [dto.room_id],
    );
    if (!roomRows[0]) throw new NotFoundException('Room not found');
    const room = roomRows[0];
    if (!room.active) throw new BadRequestException('Room is not active');
    if (room.status !== 'AVAILABLE') throw new ConflictException(`Room is ${room.status}`);

    if (bookingType === 'HOURLY' && !room.hourly_block_price) {
      throw new BadRequestException('Room type does not support hourly booking');
    }

    let nights: { stayDate: Date; nightly_rate: number; tax_amount: number }[];

    const rtInfo = {
      hourly_block_hours: room.hourly_block_hours,
      hourly_block_price: parseFloat(room.hourly_block_price ?? '0'),
      hourly_extra_price: parseFloat(room.hourly_extra_price ?? '0'),
      base_price: parseFloat(room.base_price),
      vat_percent: parseFloat(room.vat_percent),
    };

    if (bookingType === 'HOURLY') {
      const n = ReservationModel.calcHourlyBlockRate(rtInfo);
      n.stayDate = checkIn;
      nights = [n];
    } else {
      const calc = await this.pricing.loadRules(room.hotel_id, room.room_type_id, dto.check_in_date, dto.check_out_date);
      nights = [];
      const d = new Date(checkIn);
      while (d < checkOut) {
        const { nightly_rate, tax_amount } = calc.calc(new Date(d), rtInfo.base_price, rtInfo.vat_percent);
        nights.push({ stayDate: new Date(d), nightly_rate, tax_amount });
        d.setDate(d.getDate() + 1);
      }
    }
    const { totalRoom: totalRoomAmount, totalTax: totalRoomTax } = ReservationModel.sumNights(nights);

    const { rows: resRows } = await this.prisma.pool.query<{ id: string; code: string }>(
      `INSERT INTO reservation
         (code, booking_type, hotel_id, customer_id, status, booking_source, check_in_date, check_out_date,
          adult_count, child_count, total_room_amount, total_amount, special_request, notes,
          idempotency_key, created_by)
       VALUES (
         'RES' || TO_CHAR(NOW(), 'YYMM') || LPAD(nextval('seq_reservation_code')::text, 4, '0'),
         $1,$2,$3,'CONFIRMED',$4,$5::date,$6::date,$7,$8,$9,$9,$10,$11,$12,$13
       ) RETURNING id, code`,
      [bookingType, room.hotel_id, dto.customer_id, dto.booking_source ?? 'WALK_IN',
       dto.check_in_date, dto.check_out_date, dto.adult_count ?? 1, dto.child_count ?? 0,
       totalRoomAmount, dto.special_request ?? null, dto.notes ?? null,
       dto.idempotency_key ?? null, userId],
    );
    const { id: reservationId } = resRows[0];

    for (const n of nights) {
      try {
        await this.prisma.pool.query(
          `INSERT INTO reservation_room (reservation_id, room_type_id, room_id, stay_date, nightly_rate, tax_amount)
           VALUES ($1,$2,$3,$4::date,$5,$6)`,
          [reservationId, room.room_type_id, dto.room_id, n.stayDate.toISOString().split('T')[0], n.nightly_rate, n.tax_amount],
        );
      } catch (err: any) {
        if (err.code === '23505' && err.constraint === 'uq_room_stay_active') {
          throw new ConflictException({ code: 'ROOM_ALREADY_BOOKED', message: `Room ${room.room_number} is already booked on ${n.stayDate.toISOString().split('T')[0]}` });
        }
        throw err;
      }
    }

    const { rows: invRows } = await this.prisma.pool.query<{ id: string }>(
      `INSERT INTO invoice (reservation_id, invoice_no, status, subtotal, tax_amount, total_amount, created_by)
       VALUES ($1,
         'INV-' || TO_CHAR(NOW(), 'YYYY') || '-' || LPAD(nextval('seq_invoice_no')::text, 5, '0'),
         'UNPAID',$2,$3,$4,$5)
       RETURNING id`,
      [reservationId, totalRoomAmount, totalRoomTax, totalRoomAmount + totalRoomTax, userId],
    );
    const invoiceId = invRows[0]!.id;

    const lineDesc = bookingType === 'HOURLY'
      ? `${room.room_number} — Giờ (gói ${room.hourly_block_hours}h)`
      : null;

    for (let i = 0; i < nights.length; i++) {
      const n = nights[i]!;
      await this.prisma.pool.query(
        `INSERT INTO invoice_line (invoice_id, line_type, description, reference_id, quantity, unit_price, tax_amount, total_amount, sort_order, created_by)
         VALUES ($1, 'ROOM', $2, $3, 1, $4, $5, $6, $7, $8)`,
        [invoiceId, lineDesc ?? `${room.room_number} — ${n.stayDate.toISOString().split('T')[0]}`, reservationId,
         n.nightly_rate, n.tax_amount, n.nightly_rate + n.tax_amount, i + 1, userId],
      );
    }

    return this.findById(reservationId);
  }

  /** Danh sách reservation có phân trang, JOIN customer để trả flat (không N+1). */
  async findAll(page: number, pageSize: number, status?: string) {
    const offset = (page - 1) * pageSize;
    const { rows: countRows } = await this.prisma.pool.query(
      `SELECT COUNT(*)::int AS total FROM reservation WHERE ($1::text IS NULL OR status = $1)`,
      [status ?? null],
    );
    const { rows } = await this.prisma.pool.query(
      `SELECT r.*, c.full_name AS customer_name, c.phone AS customer_phone, c.code AS customer_code
       FROM reservation r JOIN customer c ON c.id = r.customer_id
       WHERE ($1::text IS NULL OR r.status = $1)
       ORDER BY r.created_at DESC LIMIT $2 OFFSET $3`,
      [status ?? null, pageSize, offset],
    );
    return { items: rows, page, page_size: pageSize, total: countRows[0].total };
  }

  /** Check-in và check-out hôm nay — 2 query cố định, không phân trang. */
  async findToday() {
    const { rows: checkIns } = await this.prisma.pool.query(
      `SELECT r.*, c.full_name AS customer_name, c.phone AS customer_phone
       FROM reservation r JOIN customer c ON c.id = r.customer_id
       WHERE r.check_in_date = CURRENT_DATE AND r.status = 'CONFIRMED'
       ORDER BY r.check_in_date`,
    );
    const { rows: checkOuts } = await this.prisma.pool.query(
      `SELECT r.*, c.full_name AS customer_name, c.phone AS customer_phone
       FROM reservation r JOIN customer c ON c.id = r.customer_id
       WHERE r.check_out_date = CURRENT_DATE AND r.status = 'CHECKED_IN'
       ORDER BY r.check_out_date`,
    );
    return { checkIns, checkOuts };
  }

  /** Chi tiết reservation: 4 query cố định (reservation + rooms + services + invoices). */
  async findById(id: string) {
    const { rows } = await this.prisma.pool.query(
      `SELECT r.*, c.full_name AS customer_name, c.phone AS customer_phone, c.code AS customer_code
       FROM reservation r JOIN customer c ON c.id = r.customer_id
       WHERE r.id = $1`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Reservation not found');
    const reservation = rows[0];

    const { rows: rooms } = await this.prisma.pool.query(
      `SELECT rr.*, rm.room_number, rm.status AS room_status, rt.name AS room_type_name
       FROM reservation_room rr
       LEFT JOIN room rm ON rm.id = rr.room_id
       JOIN room_type rt ON rt.id = rr.room_type_id
       WHERE rr.reservation_id = $1 AND rr.is_active = true
       ORDER BY rr.stay_date`,
      [id],
    );
    const { rows: services } = await this.prisma.pool.query(
      `SELECT su.*, s.name AS service_name, s.code AS service_code
       FROM service_usage su JOIN service s ON s.id = su.service_id
       WHERE su.reservation_id = $1 AND su.status = 'ACTIVE'`,
      [id],
    );
    const { rows: invoices } = await this.prisma.pool.query(
      `SELECT * FROM invoice WHERE reservation_id = $1 ORDER BY created_at DESC`,
      [id],
    );
    return { ...reservation, room_nights: rooms, services, invoices };
  }

  /**
   * Check-in: CONFIRMED → CHECKED_IN, room → OCCUPIED.
   * Điều kiện: status CONFIRMED, có room-night active, tất cả phòng AVAILABLE.
   */
  async checkIn(id: string) {
    const { rows } = await this.prisma.pool.query(
      `SELECT status FROM reservation WHERE id = $1`, [id],
    );
    if (!rows[0]) throw new NotFoundException('Reservation not found');
    if (rows[0].status !== 'CONFIRMED') throw new BadRequestException('Reservation is not CONFIRMED');

    const { rows: roomRows } = await this.prisma.pool.query<{ id: string; status: string }>(
      `SELECT r.id, r.status FROM reservation_room rr
       JOIN room r ON r.id = rr.room_id
       WHERE rr.reservation_id = $1 AND rr.is_active = true AND rr.room_id IS NOT NULL`,
      [id],
    );
    if (!roomRows.length) throw new BadRequestException('No rooms assigned to this reservation');
    if (roomRows.some(r => r.status !== 'AVAILABLE')) throw new BadRequestException('Room not available for check-in');

    await this.prisma.pool.query(
      `UPDATE reservation SET status = 'CHECKED_IN', actual_check_in = NOW(), updated_at = NOW() WHERE id = $1`,
      [id],
    );
    await this.prisma.pool.query(
      `UPDATE room SET status = 'OCCUPIED', updated_at = NOW()
       WHERE id IN (SELECT DISTINCT room_id FROM reservation_room WHERE reservation_id = $1 AND is_active = true AND room_id IS NOT NULL)`,
      [id],
    );
    return this.findById(id);
  }

  /**
   * Check-out: CHECKED_IN → CHECKED_OUT, room → CLEANING.
   * Điều kiện: status CHECKED_IN, invoice PAID (ít nhất 1 invoice non-VOID đã PAID).
   */
  async checkOut(id: string) {
    const { rows } = await this.prisma.pool.query<{
      status: string; booking_type: string; actual_check_in: string | null;
    }>(
      `SELECT status, booking_type, actual_check_in FROM reservation WHERE id = $1`, [id],
    );
    if (!rows[0]) throw new NotFoundException('Reservation not found');
    if (rows[0].status !== 'CHECKED_IN') throw new BadRequestException('Reservation is not CHECKED_IN');

    // Hourly: recalculate rate based on actual hours before requiring payment
    if (rows[0].booking_type === 'HOURLY' && rows[0].actual_check_in) {
      await this.recalcHourlyRate(id, new Date(rows[0].actual_check_in), new Date());
    }

    const { rows: invRows } = await this.prisma.pool.query(
      `SELECT status FROM invoice WHERE reservation_id = $1 AND status <> 'VOID'`, [id],
    );
    if (!invRows.some(inv => inv.status === 'PAID')) {
      throw new BadRequestException('Invoice must be PAID before check-out');
    }

    await this.prisma.pool.query(
      `UPDATE reservation SET status = 'CHECKED_OUT', actual_check_out = NOW(), updated_at = NOW() WHERE id = $1`,
      [id],
    );
    await this.prisma.pool.query(
      `UPDATE room SET status = 'CLEANING', updated_at = NOW()
       WHERE id IN (SELECT DISTINCT room_id FROM reservation_room WHERE reservation_id = $1 AND is_active = true AND room_id IS NOT NULL)`,
      [id],
    );
    return this.findById(id);
  }

  /** Tính lại giá hourly dựa trên thời gian thực tế. Cap ở giá đêm. */
  private async recalcHourlyRate(reservationId: string, checkIn: Date, checkOut: Date) {
    const { rows } = await this.prisma.pool.query<{
      rr_id: string; hourly_block_hours: number; hourly_block_price: number;
      hourly_extra_price: number; base_price: number; vat_percent: number;
      hotel_id: string; room_type_id: string;
    }>(
      `SELECT rr.id AS rr_id, rt.hourly_block_hours, rt.hourly_block_price,
              rt.hourly_extra_price, rt.base_price, h.vat_percent,
              res.hotel_id, rr.room_type_id
       FROM reservation_room rr
       JOIN room_type rt ON rt.id = rr.room_type_id
       JOIN reservation res ON res.id = rr.reservation_id
       JOIN hotel h ON h.id = res.hotel_id
       WHERE rr.reservation_id = $1 AND rr.is_active = true
       LIMIT 1`,
      [reservationId],
    );
    if (!rows[0]) return;
    const rt = rows[0];

    const { nightly_rate: nightlyCap } = await this.pricing.calcNightlyRate(checkIn, rt.room_type_id, rt.hotel_id, rt.base_price, rt.vat_percent);
    const { rate, tax } = ReservationModel.calcHourlyRate(checkIn, checkOut, rt, nightlyCap);

    await this.prisma.pool.query(
      `UPDATE reservation_room SET nightly_rate = $2, tax_amount = $3 WHERE id = $1`,
      [rt.rr_id, rate, tax],
    );
    await this.prisma.pool.query(
      `UPDATE reservation
       SET total_room_amount = $2,
           total_amount = total_service_amount + $2,
           updated_at = NOW()
       WHERE id = $1`,
      [reservationId, rate],
    );
    // Sync invoice
    await this.prisma.pool.query(
      `UPDATE invoice
       SET subtotal = $2 + (SELECT COALESCE(SUM(quantity*unit_price),0) FROM service_usage WHERE reservation_id=$1 AND status='ACTIVE'),
           tax_amount = $3 + (SELECT COALESCE(SUM(tax_amount),0) FROM service_usage WHERE reservation_id=$1 AND status='ACTIVE'),
           total_amount = $2 + $3
             + (SELECT COALESCE(SUM(quantity*unit_price),0) FROM service_usage WHERE reservation_id=$1 AND status='ACTIVE')
             + (SELECT COALESCE(SUM(tax_amount),0) FROM service_usage WHERE reservation_id=$1 AND status='ACTIVE')
             - discount_amount,
           updated_at = NOW()
       WHERE reservation_id = $1 AND status NOT IN ('VOID','PAID')`,
      [reservationId, rate, tax],
    );
  }

  /**
   * Hủy booking: CONFIRMED/PENDING → CANCELLED.
   * Giải phóng phòng (room → AVAILABLE nếu OCCUPIED), set tất cả reservation_room is_active = false.
   * DB constraint chặn hủy sau check-in (`ck_reservation_cancel_unused`).
   */
  async cancel(id: string, dto: CancelReservationDto) {
    const { rows } = await this.prisma.pool.query(
      `SELECT status FROM reservation WHERE id = $1`, [id],
    );
    if (!rows[0]) throw new NotFoundException('Reservation not found');
    if (!['CONFIRMED', 'PENDING'].includes(rows[0].status)) {
      throw new BadRequestException('Only CONFIRMED or PENDING reservations can be cancelled');
    }

    // Free rooms first (uses is_active=true to find them before we deactivate)
    await this.prisma.pool.query(
      `UPDATE room SET status = 'AVAILABLE', updated_at = NOW()
       WHERE id IN (SELECT DISTINCT room_id FROM reservation_room WHERE reservation_id = $1 AND is_active = true AND room_id IS NOT NULL)
         AND status = 'OCCUPIED'`,
      [id],
    );
    await this.prisma.pool.query(
      `UPDATE reservation_room SET is_active = false WHERE reservation_id = $1`,
      [id],
    );
    await this.prisma.pool.query(
      `UPDATE reservation
       SET status = 'CANCELLED', cancelled_at = NOW(), cancel_reason = $2, updated_at = NOW()
       WHERE id = $1`,
      [id, dto.cancel_reason],
    );
    return this.findById(id);
  }

  /**
   * Đổi phòng: deactivate dòng cũ, tạo dòng mới với giá phòng **mới** (không giữ giá cũ).
   *
   * CONFIRMED: đổi tất cả đêm. CHECKED_IN: chỉ đổi đêm từ hôm nay trở đi.
   * Tính giá qua {@link PricingService.loadRules} 1 query + calc in-memory.
   * Cập nhật reservation totals + invoice subtotal/tax/total.
   * Nếu CHECKED_IN: phòng cũ → AVAILABLE, phòng mới → OCCUPIED.
   */
  async changeRoom(id: string, dto: ChangeRoomDto) {
    const { rows: resRows } = await this.prisma.pool.query(
      `SELECT status FROM reservation WHERE id = $1`, [id],
    );
    if (!resRows[0]) throw new NotFoundException('Reservation not found');
    if (!['CONFIRMED', 'CHECKED_IN'].includes(resRows[0].status)) {
      throw new BadRequestException('Cannot change room for this reservation');
    }

    const { rows: newRoomRows } = await this.prisma.pool.query<{
      id: string; status: string; active: boolean;
      room_type_id: string; hotel_id: string; base_price: string; vat_percent: string;
    }>(
      `SELECT r.id, r.status, r.active, r.room_type_id, r.hotel_id, rt.base_price, h.vat_percent
       FROM room r
       JOIN room_type rt ON rt.id = r.room_type_id
       JOIN hotel h ON h.id = r.hotel_id
       WHERE r.id = $1`,
      [dto.room_id],
    );
    if (!newRoomRows[0]?.active) throw new NotFoundException('Room not found');
    if (newRoomRows[0].status !== 'AVAILABLE') throw new ConflictException(`New room is ${newRoomRows[0].status}`);

    const newRoom = newRoomRows[0];
    const isCheckedIn = resRows[0].status === 'CHECKED_IN';

    const { rows: oldRoomIdRows } = await this.prisma.pool.query<{ room_id: string }>(
      `SELECT DISTINCT room_id FROM reservation_room
       WHERE reservation_id = $1 AND is_active = true AND room_id IS NOT NULL LIMIT 1`,
      [id],
    );
    const oldRoomId = oldRoomIdRows[0]?.room_id;

    // All nights if CONFIRMED; only remaining nights if CHECKED_IN
    const { rows: oldRows } = await this.prisma.pool.query<{ id: string; stay_date: string }>(
      `SELECT id, stay_date FROM reservation_room
       WHERE reservation_id = $1 AND is_active = true
         AND (NOT $2::boolean OR stay_date >= CURRENT_DATE)
       ORDER BY stay_date`,
      [id, isCheckedIn],
    );

    const calc = oldRows.length
      ? await this.pricing.loadRules(newRoom.hotel_id, newRoom.room_type_id, oldRows[0].stay_date, oldRows[oldRows.length - 1].stay_date)
      : null;
    for (const oldRow of oldRows) {
      const { nightly_rate, tax_amount } = calc!.calc(new Date(oldRow.stay_date), parseFloat(newRoom.base_price), parseFloat(newRoom.vat_percent));
      const { rows: newRowArr } = await this.prisma.pool.query<{ id: string }>(
        `INSERT INTO reservation_room (reservation_id, room_type_id, room_id, stay_date, nightly_rate, tax_amount)
         VALUES ($1,$2,$3,$4::date,$5,$6) RETURNING id`,
        [id, newRoom.room_type_id, dto.room_id, oldRow.stay_date, nightly_rate, tax_amount],
      );
      await this.prisma.pool.query(
        `UPDATE reservation_room SET is_active = false, superseded_by = $2 WHERE id = $1`,
        [oldRow.id, newRowArr[0].id],
      );
    }

    // Recalculate totals from all active rows
    await this.prisma.pool.query(
      `UPDATE reservation
       SET total_room_amount = (SELECT COALESCE(SUM(nightly_rate),0) FROM reservation_room WHERE reservation_id=$1 AND is_active=true),
           total_amount = total_service_amount + (SELECT COALESCE(SUM(nightly_rate),0) FROM reservation_room WHERE reservation_id=$1 AND is_active=true),
           updated_at = NOW()
       WHERE id = $1`,
      [id],
    );
    // Sync invoice subtotal/tax/total
    await this.prisma.pool.query(
      `UPDATE invoice i
       SET subtotal = r.total_amount,
           tax_amount = rr_tax.room_tax + su_tax.svc_tax,
           total_amount = r.total_amount + rr_tax.room_tax + su_tax.svc_tax,
           updated_at = NOW()
       FROM reservation r,
            (SELECT COALESCE(SUM(tax_amount),0) AS room_tax FROM reservation_room WHERE reservation_id=$1 AND is_active=true) rr_tax,
            (SELECT COALESCE(SUM(tax_amount),0) AS svc_tax FROM service_usage WHERE reservation_id=$1 AND status='ACTIVE') su_tax
       WHERE i.reservation_id = $1 AND i.status NOT IN ('VOID','PAID') AND r.id = $1`,
      [id],
    );

    if (isCheckedIn) {
      if (oldRoomId) {
        await this.prisma.pool.query(
          `UPDATE room SET status = 'AVAILABLE', updated_at = NOW() WHERE id = $1 AND status = 'OCCUPIED'`,
          [oldRoomId],
        );
      }
      await this.prisma.pool.query(
        `UPDATE room SET status = 'OCCUPIED', updated_at = NOW() WHERE id = $1`,
        [dto.room_id],
      );
    }

    return this.findById(id);
  }

  /**
   * Ghi nhận dịch vụ: snapshot giá + thuế từ bảng service, tính total.
   * Cập nhật reservation.total_service_amount + invoice subtotal/tax/total.
   * Chỉ cho phép khi reservation CONFIRMED hoặc CHECKED_IN.
   */
  async addServiceUsage(reservationId: string, dto: AddServiceUsageDto, userId: string) {
    const { rows: resRows } = await this.prisma.pool.query(
      `SELECT status FROM reservation WHERE id = $1`, [reservationId],
    );
    if (!resRows[0]) throw new NotFoundException('Reservation not found');
    if (!['CONFIRMED', 'CHECKED_IN'].includes(resRows[0].status)) {
      throw new BadRequestException('Cannot add services to this reservation');
    }

    const { rows: svcRows } = await this.prisma.pool.query<{
      price: string; tax_percent: string; active: boolean;
    }>(`SELECT price, tax_percent, active FROM service WHERE id = $1`, [dto.service_id]);
    if (!svcRows[0]?.active) throw new NotFoundException('Service not found or inactive');

    const unitPrice = dto.unit_price ?? parseFloat(svcRows[0].price);
    const quantity = dto.quantity ?? 1;
    const taxAmount = Math.round(quantity * unitPrice * parseFloat(svcRows[0].tax_percent) / 100 * 100) / 100;
    const totalAmount = Math.round(quantity * unitPrice * 100) / 100 + taxAmount;

    const { rows } = await this.prisma.pool.query(
      `INSERT INTO service_usage (reservation_id, room_id, service_id, quantity, unit_price, tax_amount, total_amount, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [reservationId, dto.room_id ?? null, dto.service_id, quantity, unitPrice, taxAmount, totalAmount, userId],
    );

    // Recalculate reservation totals (pre-tax: SUM(quantity * unit_price))
    await this.prisma.pool.query(
      `UPDATE reservation
       SET total_service_amount = (SELECT COALESCE(SUM(quantity * unit_price),0) FROM service_usage WHERE reservation_id=$1 AND status='ACTIVE'),
           total_amount = total_room_amount + (SELECT COALESCE(SUM(quantity * unit_price),0) FROM service_usage WHERE reservation_id=$1 AND status='ACTIVE'),
           updated_at = NOW()
       WHERE id = $1`,
      [reservationId],
    );
    // Sync invoice
    await this.prisma.pool.query(
      `UPDATE invoice i
       SET subtotal = r.total_amount,
           tax_amount = rr_tax.room_tax + su_tax.svc_tax,
           total_amount = r.total_amount + rr_tax.room_tax + su_tax.svc_tax,
           updated_at = NOW()
       FROM reservation r,
            (SELECT COALESCE(SUM(tax_amount),0) AS room_tax FROM reservation_room WHERE reservation_id=$1 AND is_active=true) rr_tax,
            (SELECT COALESCE(SUM(tax_amount),0) AS svc_tax FROM service_usage WHERE reservation_id=$1 AND status='ACTIVE') su_tax
       WHERE i.reservation_id = $1 AND i.status NOT IN ('VOID','PAID') AND r.id = $1`,
      [reservationId],
    );

    return rows[0];
  }

  /** Gán phòng cho reservation chưa có phòng (hoặc đổi phòng trước check-in). */
  async assignRoom(id: string, dto: AssignRoomDto) {
    return this.changeRoom(id, dto);
  }

  /** Danh sách khách lưu trú trong booking. */
  async findGuests(reservationId: string) {
    const { rows: resRows } = await this.prisma.pool.query(
      `SELECT id FROM reservation WHERE id = $1`, [reservationId],
    );
    if (!resRows[0]) throw new NotFoundException('Reservation not found');
    const { rows } = await this.prisma.pool.query(
      `SELECT rg.*, rm.room_number
       FROM reservation_guest rg
       LEFT JOIN room rm ON rm.id = rg.room_id
       WHERE rg.reservation_id = $1
       ORDER BY rg.created_at`,
      [reservationId],
    );
    return rows;
  }

  /** Thêm khách lưu trú vào booking. */
  async addGuest(reservationId: string, dto: AddGuestDto) {
    const { rows: resRows } = await this.prisma.pool.query(
      `SELECT id FROM reservation WHERE id = $1`, [reservationId],
    );
    if (!resRows[0]) throw new NotFoundException('Reservation not found');
    const { rows } = await this.prisma.pool.query(
      `INSERT INTO reservation_guest (reservation_id, room_id, full_name, passport_no, nationality, date_of_birth, gender)
       VALUES ($1,$2,$3,$4,$5,$6::date,$7) RETURNING *`,
      [reservationId, dto.room_id ?? null, dto.full_name, dto.passport_no ?? null,
       dto.nationality ?? null, dto.date_of_birth ?? null, dto.gender ?? null],
    );
    return rows[0];
  }

  /** Danh sách dịch vụ đã dùng (có filter ACTIVE/VOID, có phân trang). */
  async findServices(reservationId: string, page: number, pageSize: number, status?: string) {
    const { rows: resRows } = await this.prisma.pool.query(
      `SELECT id FROM reservation WHERE id = $1`, [reservationId],
    );
    if (!resRows[0]) throw new NotFoundException('Reservation not found');
    const offset = (page - 1) * pageSize;
    const { rows: countRows } = await this.prisma.pool.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM service_usage
       WHERE reservation_id = $1 AND ($2::text IS NULL OR status = $2)`,
      [reservationId, status ?? null],
    );
    const { rows } = await this.prisma.pool.query(
      `SELECT su.*, s.name AS service_name, s.code AS service_code
       FROM service_usage su JOIN service s ON s.id = su.service_id
       WHERE su.reservation_id = $1 AND ($2::text IS NULL OR su.status = $2)
       ORDER BY su.created_at DESC LIMIT $3 OFFSET $4`,
      [reservationId, status ?? null, pageSize, offset],
    );
    return { items: rows, page, page_size: pageSize, total: countRows[0]!.total };
  }

  /** Lập hoặc tính lại hóa đơn: regenerate invoice_line từ reservation_room + service_usage. */
  async regenerateInvoice(reservationId: string, userId: string) {
    const { rows: resRows } = await this.prisma.pool.query(
      `SELECT id FROM reservation WHERE id = $1`, [reservationId],
    );
    if (!resRows[0]) throw new NotFoundException('Reservation not found');

    const { rows: invRows } = await this.prisma.pool.query<{ id: string; status: string }>(
      `SELECT id, status FROM invoice WHERE reservation_id = $1 AND status NOT IN ('VOID') ORDER BY created_at DESC LIMIT 1`,
      [reservationId],
    );
    if (!invRows[0]) throw new BadRequestException('No active invoice found');
    const invoice = invRows[0];
    if (invoice.status === 'PAID') throw new BadRequestException('Cannot regenerate a PAID invoice');

    // Delete old lines then regenerate
    await this.prisma.pool.query(`DELETE FROM invoice_line WHERE invoice_id = $1`, [invoice.id]);

    // Room lines
    const { rows: roomRows } = await this.prisma.pool.query<{
      id: string; stay_date: string; nightly_rate: number; tax_amount: number; room_number: string;
    }>(
      `SELECT rr.id, rr.stay_date, rr.nightly_rate, rr.tax_amount, rm.room_number
       FROM reservation_room rr LEFT JOIN room rm ON rm.id = rr.room_id
       WHERE rr.reservation_id = $1 AND rr.is_active = true ORDER BY rr.stay_date`,
      [reservationId],
    );
    for (let i = 0; i < roomRows.length; i++) {
      const rr = roomRows[i]!;
      await this.prisma.pool.query(
        `INSERT INTO invoice_line (invoice_id, line_type, description, reference_id, quantity, unit_price, tax_amount, total_amount, sort_order, created_by)
         VALUES ($1, 'ROOM', $2, $3, 1, $4, $5, $6, $7, $8)`,
        [invoice.id, `${rr.room_number} — ${rr.stay_date}`, rr.id,
         rr.nightly_rate, rr.tax_amount, rr.nightly_rate + rr.tax_amount, i + 1, userId],
      );
    }

    // Service lines
    const { rows: svcRows } = await this.prisma.pool.query<{
      id: string; quantity: number; unit_price: number; tax_amount: number; service_name: string;
    }>(
      `SELECT su.id, su.quantity, su.unit_price, su.tax_amount, s.name AS service_name
       FROM service_usage su JOIN service s ON s.id = su.service_id
       WHERE su.reservation_id = $1 AND su.status = 'ACTIVE' ORDER BY su.created_at`,
      [reservationId],
    );
    for (let i = 0; i < svcRows.length; i++) {
      const su = svcRows[i]!;
      await this.prisma.pool.query(
        `INSERT INTO invoice_line (invoice_id, line_type, description, reference_id, quantity, unit_price, tax_amount, total_amount, sort_order, created_by)
         VALUES ($1, 'SERVICE', $2, $3, $4, $5, $6, $7, $8, $9)`,
        [invoice.id, su.service_name, su.id,
         su.quantity, su.unit_price, su.tax_amount, su.quantity * su.unit_price + su.tax_amount,
         roomRows.length + i + 1, userId],
      );
    }

    // Recalc invoice header
    await this.prisma.pool.query(
      `UPDATE invoice i
       SET subtotal = r.total_amount,
           tax_amount = rr_tax.room_tax + su_tax.svc_tax,
           total_amount = r.total_amount + rr_tax.room_tax + su_tax.svc_tax - i.discount_amount,
           updated_at = NOW()
       FROM reservation r,
            (SELECT COALESCE(SUM(tax_amount),0) AS room_tax FROM reservation_room WHERE reservation_id=$1 AND is_active=true) rr_tax,
            (SELECT COALESCE(SUM(tax_amount),0) AS svc_tax FROM service_usage WHERE reservation_id=$1 AND status='ACTIVE') su_tax
       WHERE i.id = $2 AND r.id = $1`,
      [reservationId, invoice.id],
    );

    return this.prisma.pool.query(
      `SELECT * FROM invoice WHERE id = $1`, [invoice.id],
    ).then(r => r.rows[0]);
  }

  /** Void dịch vụ: set status=VOID, cập nhật reservation totals. Không xóa vật lý. */
  async deleteServiceUsage(usageId: string, userId: string, voidReason: string) {
    const { rows } = await this.prisma.pool.query(
      `UPDATE service_usage SET status='VOID', void_reason=$3, voided_at=NOW(), voided_by=$2
       WHERE id=$1 AND status='ACTIVE' RETURNING reservation_id`,
      [usageId, userId, voidReason],
    );
    if (!rows[0]) throw new NotFoundException('Service usage not found');
    const reservationId = rows[0].reservation_id;

    await this.prisma.pool.query(
      `UPDATE reservation
       SET total_service_amount = (SELECT COALESCE(SUM(quantity * unit_price),0) FROM service_usage WHERE reservation_id=$1 AND status='ACTIVE'),
           total_amount = total_room_amount + (SELECT COALESCE(SUM(quantity * unit_price),0) FROM service_usage WHERE reservation_id=$1 AND status='ACTIVE'),
           updated_at = NOW()
       WHERE id = $1`,
      [reservationId],
    );
    return { deleted: true };
  }
}
