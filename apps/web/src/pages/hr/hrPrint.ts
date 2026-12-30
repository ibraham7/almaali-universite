import { tr } from './i18n';
import { HTML_LANG, tc } from '../../i18n';
import type { HrRow } from '../../api/hrRequests';
import { STATUS_TEXT } from '../../api/requests';
import { safeLabel } from '../../api/safeLabel';

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const STEP = { PENDING: tr('waitingForSignature'), APPROVED: tr('approved2'), REJECTED: tr('rejected') } as const;

// نموذج ورقي للموظف؛ وللعمل الإضافي/الثانوي يظهر قسم «أمر الصرف» بعد الاعتماد.
export function printHrForm(r: HrRow) {
  const w = window.open('', '_blank', 'width=760,height=950');
  if (!w) return false;
  const row = (k: string, v: string) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`;
  const label = (f: HrRow['fields'][number], v: string) => f.options?.find((o) => o.value === v)?.label ?? v;
  const fields = r.fields.filter((f) => r.data[f.key] != null && r.data[f.key] !== '').map((f) => row(f.label, label(f, String(r.data[f.key])))).join('');
  const isPay = r.amount != null;
  w.document.write(`<!doctype html><html ${HTML_LANG}><head><meta charset="utf-8"><title>${esc(r.number)}</title>
<style>body{font-family:Tahoma,Arial,sans-serif;padding:32px;color:#0b2540}h1{text-align:center;margin:0}h2{text-align:center;margin:4px 0 20px;font-weight:600}
table{width:100%;border-collapse:collapse;margin-bottom:18px}th,td{border:1px solid #999;padding:9px;text-align:start}th{width:30%;background:#f1f4f8}
.sig td,.sig th{text-align:center;width:auto;height:70px;vertical-align:top}.st{font-size:12px;display:block;margin-top:6px}.ok{color:#1b5e20}.no{color:#b00020}.amt{font-size:20px;font-weight:800}</style></head><body>
<h1>${tc('almaaliPrivateUniversity')}</h1><h2>${esc(r.typeLabel)}</h2>
<table>${row(tr('requestNumber'), r.number)}${row(tr('submissionDate'), new Date(r.createdAt).toLocaleDateString('en-GB'))}${row(tr('employee'), r.employee)}${fields}${r.amount != null ? `<tr><th>${esc(r.amountLabel ?? tr('amount2'))}</th><td class="amt">${r.amount}</td></tr>` : ''}${r.note ? row(tr('notes'), r.note) : ''}${row(tr('status'), STATUS_TEXT[r.status] ?? safeLabel(r.status))}</table>
${isPay ? `<h2>${tr('paymentOrder')}</h2><table>${row(tr('beneficiary'), r.employee)}<tr><th>${tr('lumpSum')}</th><td class="amt">${r.amount}</td></tr>${row(tr('orderStatus'), r.status === 'APPROVED' ? tr('approvedRecordedAsDueAndPaidBy') : r.status === 'REJECTED' ? tr('rejected') : tr('notApprovedYet'))}${r.appliedNote ? row(tr('execution'), r.appliedNote) : ''}</table>` : ''}
<table class="sig"><tr>${r.steps.map((s) => `<th>${esc(s.label)}</th>`).join('')}<th>${tr('employeesSignature')}</th></tr>
<tr>${r.steps.map((s) => `<td><span class="${s.status === 'APPROVED' ? 'ok' : s.status === 'REJECTED' ? 'no' : ''}">${STEP[s.status]}</span><span class="st">${s.by ? esc(s.by) : ''}${s.at ? `<br>${new Date(s.at).toLocaleDateString('en-GB')}` : ''}${s.note ? `<br>${esc(s.note)}` : ''}</span></td>`).join('')}<td></td></tr></table>
<script>window.onload=function(){window.print()}</script></body></html>`);
  w.document.close();
  return true;
}
