import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class UpdateRoomDto {
  @ApiPropertyOptional() @IsOptional() @IsString() room_type_id?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() room_number?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) floor?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() active?: boolean;
}
