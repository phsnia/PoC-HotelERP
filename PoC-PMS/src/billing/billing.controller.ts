import { Body, Controller, Get, Param, Post, Query, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { BillingService } from './billing.service.js';
import { CreatePaymentDto } from './dto/create-payment.dto.js';
import { CreateRefundDto } from './dto/create-refund.dto.js';
import { VoidInvoiceDto } from './dto/void-invoice.dto.js';

interface AuthRequest { user: { id: string } }

@ApiTags('billing')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('invoices')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get()
  @ApiOperation({ summary: 'List invoices', description: 'Danh sách hóa đơn có phân trang. Filter theo status (UNPAID/PARTIAL/PAID/VOID) và reservation_id. Dùng cho màn hình công nợ / đối soát.' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'reservation_id', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'page_size', required: false, type: Number })
  findAll(
    @Query('status') status?: string,
    @Query('reservation_id') reservationId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    const p = Math.max(1, +(page ?? 1));
    const ps = Math.min(100, Math.max(1, +(pageSize ?? 20)));
    return this.billing.findAll(p, ps, status, reservationId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get invoice by id', description: 'Chi tiết hóa đơn: subtotal, tax, discount, total, paid_amount, status + danh sách invoice_line (ROOM/SERVICE) + payments. 404 nếu không tìm thấy.' })
  findOne(@Param('id') id: string) {
    return this.billing.findInvoice(id);
  }

  @Get(':id/payments')
  @ApiOperation({ summary: 'List payments of an invoice', description: 'Lịch sử thanh toán (PAYMENT) và hoàn tiền (REFUND) của hóa đơn. Filter theo status (SUCCESS/PENDING/FAILED) và type (PAYMENT/REFUND). Không phân trang (thường < 5 giao dịch/hóa đơn).' })
  @ApiQuery({ name: 'status', required: false, description: 'Filter: SUCCESS, PENDING, FAILED' })
  @ApiQuery({ name: 'type', required: false, description: 'Filter: PAYMENT hoặc REFUND' })
  findPayments(@Param('id') id: string, @Query('status') status?: string, @Query('type') type?: string) {
    return this.billing.findPayments(id, status, type);
  }

  @Post(':id/payments')
  @ApiOperation({ summary: 'Record a payment', description: 'Ghi nhận thanh toán cho hóa đơn. Tiền mặt/chuyển khoản/POS → SUCCESS ngay. Cổng online → PENDING chờ webhook. Cập nhật paid_amount và status hóa đơn (UNPAID → PARTIAL → PAID). Idempotent qua idempotency_key.' })
  createPayment(@Param('id') id: string, @Body() dto: CreatePaymentDto, @Request() req: AuthRequest) {
    return this.billing.createPayment(id, dto, req.user.id);
  }

  @Post(':id/void')
  @Roles('MANAGER')
  @ApiOperation({ summary: 'Void an invoice', description: 'Hủy hóa đơn: set status=VOID. Chỉ Manager được void. Không thể void invoice đã PAID. Ghi lý do void và thời gian.' })
  void(@Param('id') id: string, @Body() dto: VoidInvoiceDto, @Request() req: AuthRequest) {
    return this.billing.voidInvoice(id, dto, req.user.id);
  }
}

@ApiTags('payments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('payments')
export class PaymentController {
  constructor(private readonly billing: BillingService) {}

  @Post(':id/refund')
  @ApiOperation({ summary: 'Refund a payment', description: 'Hoàn tiền cho giao dịch cụ thể: tạo payment mới type=REFUND, amount âm. Chỉ refund giao dịch SUCCESS, không refund refund. Số tiền hoàn ≤ giao dịch gốc. Cập nhật paid_amount hóa đơn (SUM tính cả số âm → giảm tự động).' })
  createRefund(@Param('id') id: string, @Body() dto: CreateRefundDto, @Request() req: AuthRequest) {
    return this.billing.createRefund(id, dto, req.user.id);
  }
}
