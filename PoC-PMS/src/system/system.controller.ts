import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { SystemService } from './system.service.js';

@ApiTags('system')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class SystemController {
  constructor(private readonly system: SystemService) {}

  @Get('users')
  @Roles('MANAGER')
  @ApiOperation({ summary: 'List users', description: 'Danh sách user hệ thống có phân trang. Trả: username, full_name, email, roles, active. Chỉ MANAGER.' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'page_size', required: false, type: Number })
  findAllUsers(@Query('page') page?: string, @Query('page_size') pageSize?: string) {
    const p = Math.max(1, +(page ?? 1));
    const ps = Math.min(100, Math.max(1, +(pageSize ?? 20)));
    return this.system.findAllUsers(p, ps);
  }

  @Post('users')
  @Roles('MANAGER')
  @ApiOperation({ summary: 'Create user', description: 'Tạo user mới: username (unique), password, full_name, email, roles. Password được hash trước khi lưu. Chỉ MANAGER.' })
  createUser(@Body() dto: CreateUserDto) {
    return this.system.createUser(dto);
  }

  @Patch('users/:id')
  @Roles('MANAGER')
  @ApiOperation({ summary: 'Update user', description: 'Sửa user: full_name, email, roles, active, password. Partial update. Set active=false để vô hiệu hóa tài khoản. Chỉ MANAGER.' })
  updateUser(@Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.system.updateUser(id, dto);
  }

  @Get('audit-logs')
  @Roles('MANAGER')
  @ApiOperation({ summary: 'List audit logs', description: 'Tra audit log có phân trang: ai làm gì, khi nào, với bản ghi nào. Filter theo record_type (reservation, invoice...) và record_id. Mặc định sort -changed_at. Chỉ MANAGER.' })
  @ApiQuery({ name: 'record_type', required: false })
  @ApiQuery({ name: 'record_id', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'page_size', required: false, type: Number })
  findAuditLogs(
    @Query('record_type') recordType?: string,
    @Query('record_id') recordId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    const p = Math.max(1, +(page ?? 1));
    const ps = Math.min(100, Math.max(1, +(pageSize ?? 20)));
    return this.system.findAuditLogs(p, ps, recordType, recordId);
  }
}
