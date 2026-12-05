import { PricingModel, type PricingRuleRow } from './pricing.model.js';

const baseRule = (overrides: Partial<PricingRuleRow> = {}): PricingRuleRow => ({
  name: 'test', adjustment_type: 'PERCENTAGE', adjustment_value: '0',
  start_date: '2026-01-01', end_date: '2026-12-31', min_nights: 0, max_nights: null,
  apply_sun: true, apply_mon: true, apply_tue: true, apply_wed: true,
  apply_thu: true, apply_fri: true, apply_sat: true,
  ...overrides,
});

describe('PricingModel', () => {
  describe('calc', () => {
    it('no rules → base price', () => {
      const m = new PricingModel([]);
      const { nightly_rate } = m.calc(new Date('2026-06-10'), 800000, 8);
      expect(nightly_rate).toBe(800000);
    });

    it('percentage cộng dồn', () => {
      const m = new PricingModel([
        baseRule({ name: 'weekend', adjustment_value: '20' }),
        baseRule({ name: 'holiday', adjustment_value: '50' }),
      ]);
      // 800000 × (1 + 0.7) = 1360000
      const { nightly_rate } = m.calc(new Date('2026-06-10'), 800000, 8);
      expect(nightly_rate).toBe(1360000);
    });

    it('FIXED_AMOUNT cộng sau %', () => {
      const m = new PricingModel([
        baseRule({ adjustment_type: 'FIXED_AMOUNT', adjustment_value: '100000' }),
      ]);
      const { nightly_rate } = m.calc(new Date('2026-06-10'), 800000, 8);
      expect(nightly_rate).toBe(900000);
    });

    it('min_nights filter', () => {
      const rule = baseRule({ name: 'long stay', adjustment_value: '-10', min_nights: 5 });
      const short = new PricingModel([rule], 2);
      const long = new PricingModel([rule], 7);
      expect(short.calc(new Date('2026-06-10'), 1000000, 0).nightly_rate).toBe(1000000);
      expect(long.calc(new Date('2026-06-10'), 1000000, 0).nightly_rate).toBe(900000);
    });

    it('max_nights filter', () => {
      const rule = baseRule({ adjustment_value: '-10', min_nights: 0, max_nights: 3 });
      const ok = new PricingModel([rule], 2);
      const over = new PricingModel([rule], 5);
      expect(ok.calc(new Date('2026-06-10'), 1000000, 0).nightly_rate).toBe(900000);
      expect(over.calc(new Date('2026-06-10'), 1000000, 0).nightly_rate).toBe(1000000);
    });

    it('DOW filter — rule chỉ apply thứ 6,7', () => {
      const rule = baseRule({
        adjustment_value: '20',
        apply_sun: false, apply_mon: false, apply_tue: false, apply_wed: false,
        apply_thu: false, apply_fri: true, apply_sat: true,
      });
      const m = new PricingModel([rule]);
      // 2026-06-12 = Friday
      expect(m.calc(new Date('2026-06-12'), 800000, 0).nightly_rate).toBe(960000);
      // 2026-06-10 = Wednesday
      expect(m.calc(new Date('2026-06-10'), 800000, 0).nightly_rate).toBe(800000);
    });

    it('tax tính đúng', () => {
      const m = new PricingModel([]);
      const { tax_amount } = m.calc(new Date('2026-06-10'), 800000, 8);
      expect(tax_amount).toBe(64000);
    });
  });

  describe('quote', () => {
    it('tổng hợp nhiều đêm', () => {
      const m = new PricingModel([]);
      const result = m.quote('2026-06-10', '2026-06-12', 800000, 8);
      expect(result.nights).toHaveLength(2);
      expect(result.total_before_tax).toBe(1600000);
      expect(result.total_tax).toBe(128000);
      expect(result.total).toBe(1728000);
    });

    it('adjustments xuất hiện trong từng đêm', () => {
      const rule = baseRule({ name: 'weekend', adjustment_value: '20' });
      const m = new PricingModel([rule]);
      const result = m.quote('2026-06-10', '2026-06-11', 800000, 0);
      expect(result.nights[0].adjustments).toHaveLength(1);
      expect(result.nights[0].adjustments[0].name).toBe('weekend');
    });
  });
});
