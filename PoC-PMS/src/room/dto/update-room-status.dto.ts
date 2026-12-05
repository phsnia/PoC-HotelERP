import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

export class UpdateRoomStatusDto {
  @ApiProperty({ enum: ['AVAILABLE', 'CLEANING', 'MAINTENANCE'] })
  @IsIn(['AVAILABLE', 'CLEANING', 'MAINTENANCE'])
  status!: string;

  @ApiPropertyOptional() @IsOptional() @IsString() maintenance_note?: string;
}
