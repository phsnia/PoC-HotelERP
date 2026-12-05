import { Module } from '@nestjs/common';
import { PricingModule } from '../pricing/pricing.module.js';
import { ReservationController, ServiceUsageController } from './reservation.controller.js';
import { ReservationService } from './reservation.service.js';

@Module({
  imports: [PricingModule],
  controllers: [ReservationController, ServiceUsageController],
  providers: [ReservationService],
})
export class ReservationModule {}
