import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class AssignRoomDto {
  @ApiProperty({ description: 'UUID of the room to assign' })
  @IsString()
  room_id!: string;
}
