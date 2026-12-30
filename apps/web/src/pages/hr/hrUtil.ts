import { tr } from './i18n';
import type { HrRow } from '../../api/hrRequests';

export const summary = (r: HrRow) => r.fields.filter((f) => r.data[f.key] != null && f.key !== 'reason').map((f) => `${f.label}: ${f.options?.find((o) => o.value === String(r.data[f.key]))?.label ?? r.data[f.key]}`).join(' — ') + (r.amount != null ? ` ${tr('amount', { amount: r.amount })}` : '');
