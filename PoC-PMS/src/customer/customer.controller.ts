import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CustomerService } from './customer.service.js';
import { CreateCustomerDto } from './dto/create-customer.dto.js';
import { UpdateCustomerDto } from './dto/update-customer.dto.js';

@ApiTags('customers')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('customers')
export class CustomerController {
  constructor(private readonly customers: CustomerService) {}

  @Post()
  @ApiOperation({ summary: 'Create customer', description: 'Tạo khách hàng mới: họ tên, SĐT, email, CMND/passport, quốc tịch. Mã khách (code) sinh tự động. SĐT hoặc passport trùng → 409.' })
  create(@Body() dto: CreateCustomerDto) {
    return this.customers.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List customers', description: 'Danh sách khách hàng có phân trang. Tìm theo tên/SĐT/email/passport (search ILIKE). Sắp xếp theo created_at giảm dần.' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'page_size', required: false, type: Number })
  findAll(@Query('search') search?: string, @Query('page') page?: string, @Query('page_size') pageSize?: string) {
    const p = Math.max(1, +(page ?? 1));
    const ps = Math.min(100, Math.max(1, +(pageSize ?? 20)));
    return this.customers.findAll(p, ps, search);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get customer by id', description: 'Chi tiết khách hàng theo UUID. 404 nếu không tìm thấy.' })
  findOne(@Param('id') id: string) {
    return this.customers.findById(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update customer', description: 'Sửa thông tin khách: tên, SĐT, email, địa chỉ, CMND/passport. Partial update — chỉ gửi field cần sửa.' })
  update(@Param('id') id: string, @Body() dto: UpdateCustomerDto) {
    return this.customers.update(id, dto);
  }
}
