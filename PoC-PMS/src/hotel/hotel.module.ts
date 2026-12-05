import { Module } from '@nestjs/common';
import { HotelController } from './hotel.controller.js';
import { HotelService } from './hotel.service.js';

@Module({
  controllers: [HotelController],
  providers: [HotelService],
})
export class HotelModule {}
