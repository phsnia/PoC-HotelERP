import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class AddServiceUsageDto {
  @ApiProperty() @IsString() service_id!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() room_id?: string;
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @IsNumber() @Min(0.01) quantity?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) unit_price?: number;
}
