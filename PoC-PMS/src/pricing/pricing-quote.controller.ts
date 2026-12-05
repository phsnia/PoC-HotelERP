import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { PricingService } from './pricing.service.js';

@ApiTags('pricing')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('pricing')
export class PricingQuoteController {
  constructor(private readonly pricing: PricingService) {}

  @Get('quote')
  @ApiOperation({ summary: 'Get price quote for a stay', description: 'Báo giá: tính giá mỗi đêm cho loại phòng trong khoảng ngày. Áp dụng pricing rule (cuối tuần, mùa cao điểm...). Trả chi tiết từng đêm + tổng trước thuế. Không tạo booking.' })
  @ApiQuery({ name: 'room_type_id', required: true })
  @ApiQuery({ name: 'check_in', required: true })
  @ApiQuery({ name: 'check_out', required: true })
  quote(
    @Query('room_type_id') roomTypeId: string,
    @Query('check_in') checkIn: string,
    @Query('check_out') checkOut: string,
  ) {
    return this.pricing.quote(roomTypeId, checkIn, checkOut);
  }
}
