import { ReservationModel, type RoomTypeRateInfo } from './reservation.model.js';

const STD: RoomTypeRateInfo = {
  hourly_block_hours: 2,
  hourly_block_price: 150000,
  hourly_extra_price: 50000,
  base_price: 800000,
  vat_percent: 8,
};

describe('ReservationModel', () => {
  describe('calcHourlyBlockRate', () => {
    it('trả block price + tax', () => {
      const n = ReservationModel.calcHourlyBlockRate(STD);
      expect(n.nightly_rate).toBe(150000);
      expect(n.tax_amount).toBe(12000);
    });
  });

  describe('calcHourlyRate', () => {
    const t = (h: number) => {
      const checkIn = new Date('2026-12-05T10:00:00');
      const checkOut = new Date(checkIn.getTime() + h * 3600000);
      return ReservationModel.calcHourlyRate(checkIn, checkOut, STD, 800000);
    };

    it('within block → block price', () => {
      expect(t(1).rate).toBe(150000);
      expect(t(2).rate).toBe(150000);
    });

    it('extra hours → block + extra × hours', () => {
      // 3h = 150k + 1×50k = 200k
      expect(t(3).rate).toBe(200000);
      // 5h = 150k + 3×50k = 300k
      expect(t(5).rate).toBe(300000);
    });

    it('cap at nightly price', () => {
      // 15h = 150k + 13×50k = 800k = base_price → cap
      expect(t(15).rate).toBe(800000);
      // 20h = 150k + 18×50k = 1050k > 800k → cap
      expect(t(20).rate).toBe(800000);
    });

    it('cap respects pricing rule (nightlyCap < base_price)', () => {
      const checkIn = new Date('2026-12-05T10:00:00');
      const checkOut = new Date(checkIn.getTime() + 20 * 3600000);
      // nightlyCap = 960000 (base + 20% weekend)
      const { rate } = ReservationModel.calcHourlyRate(checkIn, checkOut, STD, 960000);
      expect(rate).toBe(960000);
    });

    it('tax is 8% rounded', () => {
      const { rate, tax } = t(3);
      expect(tax).toBe(Math.round(rate * 8 / 100 * 100) / 100);
    });
  });

  describe('sumNights', () => {
    it('sums rates and taxes', () => {
      const nights = [
        { stayDate: new Date(), nightly_rate: 800000, tax_amount: 64000 },
        { stayDate: new Date(), nightly_rate: 960000, tax_amount: 76800 },
      ];
      const { totalRoom, totalTax } = ReservationModel.sumNights(nights);
      expect(totalRoom).toBe(1760000);
      expect(totalTax).toBe(140800);
    });
  });
});
