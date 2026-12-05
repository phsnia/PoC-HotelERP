import { Module } from '@nestjs/common';
import { PricingQuoteController } from './pricing-quote.controller.js';
import { PricingController } from './pricing.controller.js';
import { PricingService } from './pricing.service.js';

@Module({
  controllers: [PricingController, PricingQuoteController],
  providers: [PricingService],
  exports: [PricingService],
})
export class PricingModule {}
