export interface RoomTypeRateInfo {
  hourly_block_hours: number;
  hourly_block_price: number;
  hourly_extra_price: number;
  base_price: number;
  vat_percent: number;
}

export interface StayNight {
  stayDate: Date;
  nightly_rate: number;
  tax_amount: number;
}

export class ReservationModel {
  static calcHourlyBlockRate(rt: RoomTypeRateInfo): StayNight {
    const rate = rt.hourly_block_price;
    const tax = ReservationModel.tax(rate, rt.vat_percent);
    return { stayDate: new Date(), nightly_rate: rate, tax_amount: tax };
  }

  static calcHourlyRate(checkIn: Date, checkOut: Date, rt: RoomTypeRateInfo, nightlyCap: number): { rate: number; tax: number } {
    const hours = Math.max(1, Math.ceil((checkOut.getTime() - checkIn.getTime()) / 3600000));
    const extra = Math.max(0, hours - rt.hourly_block_hours);
    let rate = rt.hourly_block_price + extra * rt.hourly_extra_price;
    if (rate > nightlyCap) rate = nightlyCap;
    return { rate, tax: ReservationModel.tax(rate, rt.vat_percent) };
  }

  static sumNights(nights: StayNight[]): { totalRoom: number; totalTax: number } {
    return {
      totalRoom: nights.reduce((s, n) => s + n.nightly_rate, 0),
      totalTax: nights.reduce((s, n) => s + n.tax_amount, 0),
    };
  }

  private static tax(amount: number, vatPercent: number): number {
    return Math.round(amount * vatPercent / 100 * 100) / 100;
  }
}
