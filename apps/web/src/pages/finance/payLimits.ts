import type { PayLimits } from '../../api/finance';
import { tr } from './i18n';

// وصف المبلغ المطلوب في الدفعة لهذا الطالب.
export function limitsText({ min, max, settled, blocked }: PayLimits): string {
  if (settled) return tr('nothingLeftToPay');
  if (blocked === 'EARLIER_FIRST') return tr('lastInstallmentAfterEarlier');
  if (blocked === 'FEES_UNKNOWN') return tr('lastInstallmentFeesUnknown');
  if (max === null) return tr('amountFromFeesUnknown', { min });
  return min === max ? tr('amountIsTheRemaining', { amount: max }) : tr('amountFromToTotal', { min, max });
}
