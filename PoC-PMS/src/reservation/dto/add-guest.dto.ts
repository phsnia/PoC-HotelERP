import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID } from 'class-validator';

export class AddGuestDto {
  @ApiProperty() @IsString() full_name!: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() room_id?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() passport_no?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nationality?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() date_of_birth?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() gender?: string;
}
