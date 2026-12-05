import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class CreateReservationDto {
  @ApiProperty() @IsString() customer_id!: string;
  @ApiProperty() @IsString() room_id!: string;
  @ApiPropertyOptional({ enum: ['NIGHTLY', 'HOURLY'], default: 'NIGHTLY', description: 'Loại booking: theo đêm hoặc theo giờ' })
  @IsOptional() @IsIn(['NIGHTLY', 'HOURLY']) booking_type?: string;
  @ApiProperty({ example: '2026-12-10' }) @IsDateString() check_in_date!: string;
  @ApiProperty({ example: '2026-12-12', description: 'Nightly: ngày trả. Hourly: cùng ngày check_in_date.' }) @IsDateString() check_out_date!: string;
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @IsInt() @Min(1) adult_count?: number;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @IsInt() @Min(0) child_count?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() special_request?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
  @ApiPropertyOptional({ enum: ['WALK_IN', 'PHONE', 'WEB', 'OTA'], default: 'WALK_IN' })
  @IsOptional() @IsIn(['WALK_IN', 'PHONE', 'WEB', 'OTA']) booking_source?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() idempotency_key?: string;
}
