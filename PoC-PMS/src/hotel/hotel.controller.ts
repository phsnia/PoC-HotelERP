import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { UpdateHotelDto } from './dto/update-hotel.dto.js';
import { HotelService } from './hotel.service.js';

@ApiTags('hotel')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('hotel')
export class HotelController {
  constructor(private readonly hotel: HotelService) {}

  @Get()
  @ApiOperation({ summary: 'List all hotels', description: 'Trả thông tin khách sạn: tên, SĐT, email, địa chỉ, timezone, tiền tệ, % VAT. Hệ thống đơn khách sạn nên chỉ có 1 row.' })
  findAll() {
    return this.hotel.findAll();
  }

  @Put()
  @UseGuards(RolesGuard)
  @Roles('MANAGER')
  @ApiOperation({ summary: 'Update hotel config', description: 'Cập nhật cấu hình khách sạn: tên, liên hệ, timezone, tiền tệ, % VAT. Chỉ gửi field cần sửa (partial update). Chỉ MANAGER.' })
  update(@Body() dto: UpdateHotelDto) {
    return this.hotel.update(dto);
  }
}
