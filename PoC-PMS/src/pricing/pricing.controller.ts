import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/roles.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CreatePricingRuleDto } from './dto/create-pricing-rule.dto.js';
import { UpdatePricingRuleDto } from './dto/update-pricing-rule.dto.js';
import { PricingService } from './pricing.service.js';

@ApiTags('pricing')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('pricing-rules')
export class PricingController {
  constructor(private readonly pricing: PricingService) {}

  @Get()
  @ApiOperation({ summary: 'List pricing rules', description: 'Danh sách rule giá có phân trang. Rule quyết định giá phòng theo ngày: % tăng/giảm, ngày áp dụng, priority. Rule cao priority hơn ghi đè rule thấp.' })
  @ApiQuery({ name: 'hotel_id', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'page_size', required: false, type: Number })
  findAll(@Query('hotel_id') hotelId?: string, @Query('page') page?: string, @Query('page_size') pageSize?: string) {
    const p = Math.max(1, +(page ?? 1));
    const ps = Math.min(100, Math.max(1, +(pageSize ?? 20)));
    return this.pricing.findAll(p, ps, hotelId);
  }

  @Post()
  @Roles('MANAGER')
  @ApiOperation({ summary: 'Create pricing rule', description: 'Tạo rule giá: tên, loại phòng, % điều chỉnh, ngày bắt đầu/kết thúc, priority, days_of_week. Chỉ MANAGER.' })
  create(@Body() dto: CreatePricingRuleDto) {
    return this.pricing.create(dto);
  }

  @Patch(':id')
  @Roles('MANAGER')
  @ApiOperation({ summary: 'Update pricing rule', description: 'Sửa rule giá: tên, %, ngày, priority, active. Partial update. Set active=false để ngừng áp dụng. Chỉ MANAGER.' })
  update(@Param('id') id: string, @Body() dto: UpdatePricingRuleDto) {
    return this.pricing.update(id, dto);
  }

  @Delete(':id')
  @Roles('MANAGER')
  @ApiOperation({ summary: 'Soft-delete pricing rule', description: 'Xóa mềm rule giá: set active=false. Rule đã áp dụng cho booking cũ không bị ảnh hưởng (giá snapshot lúc tạo booking). Chỉ MANAGER.' })
  remove(@Param('id') id: string) {
    return this.pricing.remove(id);
  }
}
