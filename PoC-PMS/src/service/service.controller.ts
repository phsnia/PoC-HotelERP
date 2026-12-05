import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CreateServiceDto } from './dto/create-service.dto.js';
import { UpdateServiceDto } from './dto/update-service.dto.js';
import { ServiceService } from './service.service.js';

@ApiTags('services')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('services')
export class ServiceController {
  constructor(private readonly services: ServiceService) {}

  @Get()
  @ApiOperation({ summary: 'List services', description: 'Trả mảng danh mục dịch vụ (< 20, không phân trang): tên, mã, đơn giá, % thuế, active. Lễ tân dùng khi ghi dịch vụ cho khách.' })
  findAll() {
    return this.services.findAll();
  }

  @Post()
  @ApiOperation({ summary: 'Create service', description: 'Tạo dịch vụ mới: tên, mã (unique), đơn giá, % thuế. Mã dịch vụ dùng để tra cứu nhanh (vd: MINIBAR, LAUNDRY). Chỉ MANAGER.' })
  create(@Body() dto: CreateServiceDto) {
    return this.services.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update service', description: 'Sửa dịch vụ: tên, đơn giá, % thuế, active. Set active=false để ngừng bán. Dịch vụ đã ghi cho booking cũ giữ giá snapshot. Chỉ MANAGER.' })
  update(@Param('id') id: string, @Body() dto: UpdateServiceDto) {
    return this.services.update(id, dto);
  }
}
