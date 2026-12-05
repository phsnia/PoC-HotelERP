import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { CreateRoomDto } from './dto/create-room.dto.js';
import { CreateRoomTypeDto } from './dto/create-room-type.dto.js';
import { UpdateRoomDto } from './dto/update-room.dto.js';
import { UpdateRoomStatusDto } from './dto/update-room-status.dto.js';
import { UpdateRoomTypeDto } from './dto/update-room-type.dto.js';
import { RoomService } from './room.service.js';

@ApiTags('rooms')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class RoomController {
  constructor(private readonly rooms: RoomService) {}

  @Get('room-types')
  @ApiOperation({ summary: 'List room types', description: 'Trả mảng loại phòng (≤ 10, không phân trang). Mỗi loại có: tên, base_price, max_adult, max_child, active.' })
  @ApiQuery({ name: 'hotel_id', required: false })
  listRoomTypes(@Query('hotel_id') hotelId?: string) {
    return this.rooms.findAllRoomTypes(hotelId);
  }

  @Post('room-types')
  @ApiOperation({ summary: 'Create room type', description: 'Tạo loại phòng mới: tên, giá gốc (base_price trước thuế), sức chứa (max_adult, max_child). Giá gốc là mốc tính pricing rule.' })
  createRoomType(@Body() dto: CreateRoomTypeDto) {
    return this.rooms.createRoomType(dto);
  }

  @Patch('room-types/:id')
  @ApiOperation({ summary: 'Update room type', description: 'Sửa loại phòng: tên, giá gốc, sức chứa, active. Set active=false để ngừng bán (soft-delete). Partial update.' })
  updateRoomType(@Param('id') id: string, @Body() dto: UpdateRoomTypeDto) {
    return this.rooms.updateRoomType(id, dto);
  }

  @Post('rooms')
  @ApiOperation({ summary: 'Create room', description: 'Tạo phòng mới: số phòng (unique), tầng, loại phòng. Phòng mới mặc định status=AVAILABLE.' })
  createRoom(@Body() dto: CreateRoomDto) {
    return this.rooms.createRoom(dto);
  }

  @Get('rooms')
  @ApiOperation({ summary: 'List rooms', description: 'Trả mảng phòng (~20 phòng, không phân trang). Filter theo hotel_id, status (AVAILABLE/OCCUPIED/CLEANING/MAINTENANCE). Kèm thông tin room_type.' })
  @ApiQuery({ name: 'hotel_id', required: false })
  @ApiQuery({ name: 'status', required: false })
  listRooms(@Query('hotel_id') hotelId?: string, @Query('status') status?: string) {
    return this.rooms.findAllRooms(hotelId, status);
  }

  @Get('rooms/availability')
  @ApiOperation({ summary: 'List available rooms for date range', description: 'Phòng trống trong khoảng ngày: loại trừ phòng đã có reservation_room active. check_in, check_out bắt buộc (YYYY-MM-DD). Trả mảng kèm room_type.' })
  @ApiQuery({ name: 'check_in', required: true })
  @ApiQuery({ name: 'check_out', required: true })
  @ApiQuery({ name: 'hotel_id', required: false })
  findAvailability(
    @Query('check_in') checkIn: string,
    @Query('check_out') checkOut: string,
    @Query('hotel_id') hotelId?: string,
  ) {
    return this.rooms.findAvailability(checkIn, checkOut, hotelId);
  }

  @Get('housekeeping/rooms')
  @ApiOperation({ summary: 'List rooms needing cleaning', description: 'Trả mảng phòng có status=CLEANING. Dùng cho màn hình Housekeeping. Phòng chuyển CLEANING tự động sau check-out.' })
  @ApiQuery({ name: 'hotel_id', required: false })
  housekeepingRooms(@Query('hotel_id') hotelId?: string) {
    return this.rooms.findHousekeepingRooms(hotelId);
  }

  @Get('rooms/:id')
  @ApiOperation({ summary: 'Get room by id', description: 'Chi tiết phòng: số phòng, tầng, loại phòng, status hiện tại. 404 nếu không tìm thấy.' })
  getRoom(@Param('id') id: string) {
    return this.rooms.findRoomById(id);
  }

  @Patch('rooms/:id')
  @ApiOperation({ summary: 'Update room', description: 'Sửa thông tin phòng: số phòng, tầng, loại phòng, active. Partial update — chỉ gửi field cần sửa.' })
  updateRoom(@Param('id') id: string, @Body() dto: UpdateRoomDto) {
    return this.rooms.updateRoom(id, dto);
  }

  @Patch('rooms/:id/status')
  @ApiOperation({ summary: 'Update room status', description: 'Đổi trạng thái vật lý phòng: AVAILABLE, OCCUPIED, CLEANING, MAINTENANCE. Lễ tân/Manager dùng để đánh dấu bảo trì hoặc sẵn sàng.' })
  updateStatus(@Param('id') id: string, @Body() dto: UpdateRoomStatusDto) {
    return this.rooms.updateRoomStatus(id, dto);
  }

  @Post('rooms/:id/cleaning/complete')
  @ApiOperation({ summary: 'Mark room cleaning complete', description: 'Housekeeping xác nhận dọn xong: CLEANING → AVAILABLE. Chỉ chấp nhận phòng đang CLEANING, còn lại → 400.' })
  completeClean(@Param('id') id: string) {
    return this.rooms.completeClean(id);
  }
}
