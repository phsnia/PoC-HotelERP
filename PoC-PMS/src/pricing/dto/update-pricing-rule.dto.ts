import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString } from 'class-validator';

export class UpdatePricingRuleDto {
  @ApiPropertyOptional() @IsOptional() @IsString() name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() active?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsDateString() start_date?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() end_date?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() apply_mon?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() apply_tue?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() apply_wed?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() apply_thu?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() apply_fri?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() apply_sat?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() apply_sun?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsInt() min_nights?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() max_nights?: number;
  @ApiPropertyOptional() @IsOptional() @IsIn(['PERCENTAGE', 'FIXED_AMOUNT']) adjustment_type?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() adjustment_value?: number;
}
