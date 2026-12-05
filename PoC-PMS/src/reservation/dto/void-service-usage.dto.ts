import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class VoidServiceUsageDto {
  @ApiProperty() @IsNotEmpty() @IsString() void_reason!: string;
}
