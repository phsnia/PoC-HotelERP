import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class UpdateRoomTypeDto {
  @ApiPropertyOptional() @IsOptional() @IsString() name?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) capacity?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) base_price?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) hourly_block_hours?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) hourly_block_price?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) hourly_extra_price?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() active?: boolean;
}
