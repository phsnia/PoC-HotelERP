import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePaymentDto } from './dto/create-payment.dto.js';
import { CreateRefundDto } from './dto/create-refund.dto.js';
import { VoidInvoiceDto } from './dto/void-invoice.dto.js';

@Injectable()
export class BillingService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(page: number, pageSize: number, status?: string, reservationId?: string) {
    const offset = (page - 1) * pageSize;
    const { rows: countRows } = await this.prisma.pool.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM invoice
       WHERE ($1::text IS NULL OR status = $1) AND ($2::uuid IS NULL OR reservation_id = $2)`,
      [status ?? null, reservationId ?? null],
    );
    const { rows } = await this.prisma.pool.query(
      `SELECT i.*, r.code AS reservation_code
       FROM invoice i JOIN reservation r ON r.id = i.reservation_id
       WHERE ($1::text IS NULL OR i.status = $1) AND ($2::uuid IS NULL OR i.reservation_id = $2)
       ORDER BY i.created_at DESC
       LIMIT $3 OFFSET $4`,
      [status ?? null, reservationId ?? null, pageSize, offset],
    );
    return { items: rows, page, page_size: pageSize, total: countRows[0]!.total };
  }

  async findInvoice(id: string) {
    const { rows } = await this.prisma.pool.query(
      `SELECT i.*, r.code AS reservation_code
       FROM invoice i JOIN reservation r ON r.id = i.reservation_id
       WHERE i.id = $1`,
      [id],
    );
    if (!rows[0]) throw new NotFoundException('Invoice not found');
    const invoice = rows[0];

    const { rows: lines } = await this.prisma.pool.query(
      `SELECT * FROM invoice_line WHERE invoice_id = $1 ORDER BY sort_order, created_at`,
      [id],
    );
    const { rows: payments } = await this.prisma.pool.query(
      `SELECT * FROM payment WHERE invoice_id = $1 ORDER BY created_at`,
      [id],
    );
    return { ...invoice, lines, payments };
  }

  async createPayment(invoiceId: string, dto: CreatePaymentDto, userId: string) {
    const { rows: invRows } = await this.prisma.pool.query(
      `SELECT id, status, total_amount, paid_amount FROM invoice WHERE id = $1`,
      [invoiceId],
    );
    if (!invRows[0]) throw new NotFoundException('Invoice not found');
    const inv = invRows[0];
    if (['VOID', 'PAID'].includes(inv.status)) {
      throw new BadRequestException(`Invoice is already ${inv.status}`);
    }

    await this.prisma.pool.query(
      `INSERT INTO payment (invoice_id, payment_method, amount, status, reference_no, idempotency_key, created_by)
       VALUES ($1,$2,$3,'SUCCESS',$4,$5,$6)`,
      [invoiceId, dto.payment_method, dto.amount, dto.reference_no ?? null, dto.idempotency_key ?? null, userId],
    );

    const { rows: updated } = await this.prisma.pool.query(
      `UPDATE invoice
       SET paid_amount = paid_amount + $1,
           status = CASE
             WHEN paid_amount + $1 >= total_amount THEN 'PAID'
             WHEN paid_amount + $1 > 0 THEN 'PARTIAL'
             ELSE 'UNPAID'
           END,
           updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [dto.amount, invoiceId],
    );
    return updated[0];
  }

  async findPayments(invoiceId: string, status?: string, type?: string) {
    const { rows: invRows } = await this.prisma.pool.query(
      `SELECT id FROM invoice WHERE id = $1`, [invoiceId],
    );
    if (!invRows[0]) throw new NotFoundException('Invoice not found');
    const { rows } = await this.prisma.pool.query(
      `SELECT * FROM payment
       WHERE invoice_id = $1
         AND ($2::text IS NULL OR status = $2)
         AND ($3::text IS NULL OR type = $3)
       ORDER BY created_at`,
      [invoiceId, status ?? null, type ?? null],
    );
    return rows;
  }

  async createRefund(paymentId: string, dto: CreateRefundDto, userId: string) {
    const { rows: payRows } = await this.prisma.pool.query<{
      id: string; invoice_id: string; amount: number; status: string; type: string; payment_method: string;
    }>(
      `SELECT id, invoice_id, amount, status, type, payment_method FROM payment WHERE id = $1`,
      [paymentId],
    );
    if (!payRows[0]) throw new NotFoundException('Payment not found');
    const original = payRows[0];
    if (original.type === 'REFUND') throw new BadRequestException('Cannot refund a refund');
    if (original.status !== 'SUCCESS') throw new BadRequestException('Can only refund SUCCESS payments');
    if (dto.amount > original.amount) throw new BadRequestException('Refund amount exceeds original payment');

    const { rows: refundRows } = await this.prisma.pool.query(
      `INSERT INTO payment (invoice_id, type, payment_method, amount, status, original_payment_id, refund_reason, reference_no, idempotency_key, created_by)
       VALUES ($1, 'REFUND', $2, $3, 'SUCCESS', $4, $5, $6, $7, $8) RETURNING *`,
      [original.invoice_id, original.payment_method, -dto.amount, paymentId,
       dto.refund_reason, dto.reference_no ?? null, dto.idempotency_key ?? null, userId],
    );

    // Update invoice paid_amount and status
    await this.prisma.pool.query(
      `UPDATE invoice
       SET paid_amount = (SELECT COALESCE(SUM(amount),0) FROM payment WHERE invoice_id = $1 AND status = 'SUCCESS'),
           status = CASE
             WHEN (SELECT COALESCE(SUM(amount),0) FROM payment WHERE invoice_id = $1 AND status = 'SUCCESS') >= total_amount THEN 'PAID'
             WHEN (SELECT COALESCE(SUM(amount),0) FROM payment WHERE invoice_id = $1 AND status = 'SUCCESS') > 0 THEN 'PARTIAL'
             ELSE 'UNPAID'
           END,
           updated_at = NOW()
       WHERE id = $1`,
      [original.invoice_id],
    );

    return refundRows[0];
  }

  async voidInvoice(id: string, dto: VoidInvoiceDto, userId: string) {
    const { rows } = await this.prisma.pool.query(
      `SELECT status FROM invoice WHERE id = $1`, [id],
    );
    if (!rows[0]) throw new NotFoundException('Invoice not found');
    if (rows[0].status === 'VOID') throw new BadRequestException('Invoice is already VOID');
    if (rows[0].status === 'PAID') throw new BadRequestException('Cannot void a PAID invoice');

    const { rows: updated } = await this.prisma.pool.query(
      `UPDATE invoice
       SET status = 'VOID', void_reason = $2, voided_at = NOW(), voided_by = $3, updated_at = NOW()
       WHERE id = $1 RETURNING *`,
      [id, dto.void_reason, userId],
    );
    return updated[0];
  }
}
