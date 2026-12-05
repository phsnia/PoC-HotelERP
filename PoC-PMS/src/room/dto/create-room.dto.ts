import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreateRoomDto {
  @ApiProperty() @IsNotEmpty() @IsString() hotel_id!: string;
  @ApiProperty() @IsNotEmpty() @IsString() room_type_id!: string;
  @ApiProperty() @IsNotEmpty() @IsString() room_number!: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) floor?: number;
}
