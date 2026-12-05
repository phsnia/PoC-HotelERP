import type { PricingModel } from './pricing.model.js';

export interface IPricingService {
  calcNightlyRate(
    stayDate: Date,
    roomTypeId: string,
    hotelId: string,
    basePrice: number,
    vatPercent: number,
  ): Promise<{ nightly_rate: number; tax_amount: number }>;

  loadRules(
    hotelId: string,
    roomTypeId: string,
    startDate: string,
    endDate: string,
  ): Promise<PricingModel>;
}
