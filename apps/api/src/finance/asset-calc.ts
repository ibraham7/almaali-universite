import { round2 } from './voucher-calc.js';

// القيمة الدفترية بالإهلاك الثابت الشهري بلا قيمة خردة. بلا عمر افتراضي = لا إهلاك.
export function bookValue(total: number, acquiredAt: Date, lifeYears: number | null, asOf: Date) {
  if (!lifeYears || lifeYears <= 0) return { depreciation: 0, book: round2(total) };
  const months = Math.max(0, (asOf.getUTCFullYear() - acquiredAt.getUTCFullYear()) * 12 + (asOf.getUTCMonth() - acquiredAt.getUTCMonth()));
  const dep = round2(Math.min(total, (total * months) / (lifeYears * 12)));
  return { depreciation: dep, book: round2(total - dep) };
}
