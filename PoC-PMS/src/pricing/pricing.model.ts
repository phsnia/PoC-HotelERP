const DOW_COLS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

export interface PricingRuleRow {
  name: string;
  adjustment_type: string;
  adjustment_value: string;
  start_date: string;
  end_date: string;
  min_nights: number;
  max_nights: number | null;
  apply_sun: boolean;
  apply_mon: boolean;
  apply_tue: boolean;
  apply_wed: boolean;
  apply_thu: boolean;
  apply_fri: boolean;
  apply_sat: boolean;
}

export interface NightResult {
  date: string;
  base_price: number;
  adjustments: { name: string; type: string; value: number }[];
  final_price: number;
  tax_amount: number;
}

export class PricingModel {
  constructor(private readonly rules: PricingRuleRow[], private readonly totalNights: number = 0) {}

  calc(stayDate: Date, basePrice: number, vatPercent: number) {
    const dow = DOW_COLS[stayDate.getDay()]!;
    const dateStr = stayDate.toISOString().split('T')[0]!;

    let sumPct = 0, sumFixed = 0;
    const adjustments: { name: string; type: string; value: number }[] = [];
    for (const r of this.rules) {
      if (r[`apply_${dow}` as keyof PricingRuleRow] !== true) continue;
      if (dateStr < r.start_date || dateStr > r.end_date) continue;
      if (this.totalNights < r.min_nights) continue;
      if (r.max_nights !== null && this.totalNights > r.max_nights) continue;
      const val = parseFloat(r.adjustment_value);
      if (r.adjustment_type === 'PERCENTAGE') sumPct += val;
      else sumFixed += val;
      adjustments.push({ name: r.name, type: r.adjustment_type, value: val });
    }
    const nightly_rate = Math.round((basePrice * (1 + sumPct / 100) + sumFixed) * 100) / 100;
    const tax_amount = Math.round((nightly_rate * vatPercent / 100) * 100) / 100;
    return { nightly_rate, tax_amount, adjustments };
  }

  quote(checkIn: string, checkOut: string, basePrice: number, vatPercent: number) {
    const nights: NightResult[] = [];
    const d = new Date(checkIn);
    const end = new Date(checkOut);
    while (d < end) {
      const { nightly_rate, tax_amount, adjustments } = this.calc(new Date(d), basePrice, vatPercent);
      nights.push({ date: d.toISOString().split('T')[0]!, base_price: basePrice, adjustments, final_price: nightly_rate, tax_amount });
      d.setDate(d.getDate() + 1);
    }
    const totalBeforeTax = nights.reduce((s, n) => s + n.final_price, 0);
    const totalTax = nights.reduce((s, n) => s + n.tax_amount, 0);
    return { nights, total_before_tax: totalBeforeTax, total_tax: totalTax, total: totalBeforeTax + totalTax };
  }
}
