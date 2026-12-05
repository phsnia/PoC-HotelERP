import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class CreatePaymentDto {
  @ApiProperty({ enum: ['CASH', 'CARD', 'BANK_TRANSFER', 'E_WALLET', 'ONLINE_GATEWAY'] })
  @IsIn(['CASH', 'CARD', 'BANK_TRANSFER', 'E_WALLET', 'ONLINE_GATEWAY'])
  payment_method!: string;

  @ApiProperty() @IsNumber() @Min(0.01) amount!: number;
  @ApiPropertyOptional() @IsOptional() @IsString() reference_no?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() idempotency_key?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() notes?: string;
}
