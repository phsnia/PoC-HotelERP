import { Body, Controller, Get, Param, Post, Query, Request, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { AddGuestDto } from './dto/add-guest.dto.js';
import { AddServiceUsageDto } from './dto/add-service-usage.dto.js';
import { AssignRoomDto } from './dto/assign-room.dto.js';
import { CancelReservationDto } from './dto/cancel-reservation.dto.js';
import { ChangeRoomDto } from './dto/change-room.dto.js';
import { CreateReservationDto } from './dto/create-reservation.dto.js';
import { VoidServiceUsageDto } from './dto/void-service-usage.dto.js';
import { ReservationService } from './reservation.service.js';

interface AuthRequest { user: { id: string } }

@ApiTags('reservations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('reservations')
export class ReservationController {
  constructor(private readonly reservations: ReservationService) {}

  @Post()
  @ApiOperation({ summary: 'Create reservation', description: 'Tạo booking walk-in/phone: chọn khách, loại phòng, ngày vào/ra. Tự tính giá qua pricing rule, tạo reservation_room cho mỗi đêm. Có thể gán phòng ngay (room_id) hoặc gán sau.' })
  create(@Body() dto: CreateReservationDto, @Request() req: AuthRequest) {
    return this.reservations.create(dto, req.user.id);
  }

  @Get()
  @ApiOperation({ summary: 'List reservations', description: 'Danh sách booking có phân trang. Filter theo status (CONFIRMED/CHECKED_IN/CHECKED_OUT/CANCELLED/NO_SHOW). Sắp xếp theo created_at giảm dần.' })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'page_size', required: false, type: Number })
  findAll(@Query('status') status?: string, @Query('page') page?: string, @Query('page_size') pageSize?: string) {
    const p = Math.max(1, +(page ?? 1));
    const ps = Math.min(100, Math.max(1, +(pageSize ?? 20)));
    return this.reservations.findAll(p, ps, status);
  }

  @Get('today')
  @ApiOperation({ summary: "Today's check-ins and check-outs", description: 'Trả { check_ins: [], check_outs: [] } cho ngày hôm nay. Không phân trang (thường < 20). Dùng cho dashboard lễ tân.' })
  findToday() {
    return this.reservations.findToday();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get reservation by id', description: 'Chi tiết booking: thông tin chính + room_nights (mỗi đêm/phòng/giá) + guests + invoice. 404 nếu không tìm thấy.' })
  findOne(@Param('id') id: string) {
    return this.reservations.findById(id);
  }

  @Post(':id/check-in')
  @ApiOperation({ summary: 'Check in', description: 'Check-in booking: CONFIRMED → CHECKED_IN. Ghi actual_check_in. Phòng chuyển OCCUPIED. Yêu cầu đã gán phòng, nếu chưa → 400.' })
  checkIn(@Param('id') id: string) {
    return this.reservations.checkIn(id);
  }

  @Post(':id/check-out')
  @ApiOperation({ summary: 'Check out', description: 'Check-out: CHECKED_IN → CHECKED_OUT. Ghi actual_check_out. Phòng chuyển CLEANING. Yêu cầu invoice đã PAID, nếu chưa → 400.' })
  checkOut(@Param('id') id: string) {
    return this.reservations.checkOut(id);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel reservation', description: 'Hủy booking: CONFIRMED → CANCELLED. Giải phóng phòng (reservation_room deactivate). Ghi lý do hủy. Không hủy được khi đã CHECKED_IN.' })
  cancel(@Param('id') id: string, @Body() dto: CancelReservationDto) {
    return this.reservations.cancel(id, dto);
  }

  @Post(':id/move-room')
  @ApiOperation({ summary: 'Change room', description: 'Đổi phòng: deactivate dòng reservation_room cũ, tạo dòng mới với giá phòng mới (tính lại qua pricing rule). CONFIRMED → đổi tất cả đêm. CHECKED_IN → chỉ đổi đêm còn lại. Cập nhật invoice.' })
  changeRoom(@Param('id') id: string, @Body() dto: ChangeRoomDto) {
    return this.reservations.changeRoom(id, dto);
  }

  @Post(':id/assign-room')
  @ApiOperation({ summary: 'Assign room to reservation', description: 'Gán phòng cho booking chưa có phòng hoặc đổi phòng trước check-in. Nội bộ delegate sang changeRoom — tính giá phòng mới, tạo reservation_room, cập nhật invoice.' })
  assignRoom(@Param('id') id: string, @Body() dto: AssignRoomDto) {
    return this.reservations.assignRoom(id, dto);
  }

  @Get(':id/guests')
  @ApiOperation({ summary: 'List guests of a reservation', description: 'Trả mảng khách lưu trú (reservation_guest) trong booking. Mỗi khách có thể gán vào 1 phòng cụ thể. Không phân trang (thường < 10 khách/booking).' })
  findGuests(@Param('id') id: string) {
    return this.reservations.findGuests(id);
  }

  @Post(':id/guests')
  @ApiOperation({ summary: 'Add guest to reservation', description: 'Thêm khách lưu trú vào booking. Lưu thông tin CMND/hộ chiếu, quốc tịch, giới tính cho khai báo tạm trú. Không ảnh hưởng giá hay hóa đơn.' })
  addGuest(@Param('id') id: string, @Body() dto: AddGuestDto) {
    return this.reservations.addGuest(id, dto);
  }

  @Get(':id/services')
  @ApiOperation({ summary: 'List service usages of a reservation', description: 'Danh sách dịch vụ đã ghi nhận cho booking, có phân trang và filter theo status (ACTIVE/VOID). Trả kèm service_name và service_code.' })
  @ApiQuery({ name: 'status', required: false, description: 'Filter: ACTIVE hoặc VOID' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'page_size', required: false, type: Number })
  findServices(
    @Param('id') id: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    const p = Math.max(1, +(page ?? 1));
    const ps = Math.min(100, Math.max(1, +(pageSize ?? 20)));
    return this.reservations.findServices(id, p, ps, status);
  }

  @Post(':id/services')
  @ApiOperation({ summary: 'Add service usage to reservation', description: 'Ghi nhận dịch vụ: snapshot giá + thuế từ bảng service tại thời điểm ghi. Cập nhật reservation.total_service_amount và invoice subtotal/tax/total. Chỉ cho phép khi CONFIRMED hoặc CHECKED_IN.' })
  addService(@Param('id') id: string, @Body() dto: AddServiceUsageDto, @Request() req: AuthRequest) {
    return this.reservations.addServiceUsage(id, dto, req.user.id);
  }

  @Post(':id/invoice')
  @ApiOperation({ summary: 'Regenerate invoice', description: 'Lập hoặc tính lại hóa đơn active: xóa invoice_line cũ, tạo lại từ reservation_room (ROOM) + service_usage (SERVICE). Cập nhật subtotal/tax/total. Không thể gọi khi invoice đã PAID.' })
  regenerateInvoice(@Param('id') id: string, @Request() req: AuthRequest) {
    return this.reservations.regenerateInvoice(id, req.user.id);
  }

}

@ApiTags('service-usages')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('service-usages')
export class ServiceUsageController {
  constructor(private readonly reservations: ReservationService) {}

  @Post(':id/void')
  @ApiOperation({ summary: 'Void service usage', description: 'Void dịch vụ: đánh dấu status=VOID (không xóa vật lý). Cập nhật reservation totals và invoice. Ghi lý do void.' })
  deleteService(@Param('id') id: string, @Body() dto: VoidServiceUsageDto, @Request() req: AuthRequest) {
    return this.reservations.deleteServiceUsage(id, req.user.id, dto.void_reason);
  }
}
