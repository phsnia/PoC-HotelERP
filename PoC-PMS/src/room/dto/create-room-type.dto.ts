import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateRoomTypeDto {
  @ApiProperty() @IsString() hotel_id!: string;
  @ApiProperty() @IsString() code!: string;
  @ApiProperty() @IsString() name!: string;
  @ApiProperty() @IsInt() @Min(1) capacity!: number;
  @ApiProperty() @IsNumber() @Min(0) base_price!: number;
  @ApiPropertyOptional({ description: 'Số giờ gói đầu (mặc định 2)', default: 2 }) @IsOptional() @IsInt() @Min(1) hourly_block_hours?: number;
  @ApiPropertyOptional({ description: 'Giá gói giờ đầu' }) @IsOptional() @IsNumber() @Min(0) hourly_block_price?: number;
  @ApiPropertyOptional({ description: 'Giá mỗi giờ thêm' }) @IsOptional() @IsNumber() @Min(0) hourly_extra_price?: number;
  @ApiPropertyOptional({ default: true }) @IsOptional() active?: boolean;
}
