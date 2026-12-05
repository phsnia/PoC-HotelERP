import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreateRefundDto {
  @ApiProperty({ description: 'Refund amount (positive number, will be stored as negative)' })
  @IsNumber() @Min(0.01)
  amount!: number;

  @ApiProperty({ description: 'Refund reason' })
  @IsString()
  refund_reason!: string;

  @ApiPropertyOptional() @IsOptional() @IsString() reference_no?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() idempotency_key?: string;
}
