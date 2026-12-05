import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString } from 'class-validator';

export class CreatePricingRuleDto {
  @ApiProperty() @IsString() hotel_id!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() room_type_id?: string;
  @ApiProperty() @IsString() name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @IsInt() priority?: number;
  @ApiProperty() @IsDateString() start_date!: string;
  @ApiProperty() @IsDateString() end_date!: string;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() apply_mon?: boolean;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() apply_tue?: boolean;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() apply_wed?: boolean;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() apply_thu?: boolean;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() apply_fri?: boolean;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() apply_sat?: boolean;
  @ApiPropertyOptional({ default: false }) @IsOptional() @IsBoolean() apply_sun?: boolean;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @IsInt() min_nights?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() max_nights?: number;
  @ApiProperty({ enum: ['PERCENTAGE', 'FIXED_AMOUNT'] }) @IsIn(['PERCENTAGE', 'FIXED_AMOUNT']) adjustment_type!: string;
  @ApiProperty() @IsNumber() adjustment_value!: number;
}
