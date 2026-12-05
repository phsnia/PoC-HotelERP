import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class CancelReservationDto {
  @ApiProperty() @IsNotEmpty() @IsString() cancel_reason!: string;
}
