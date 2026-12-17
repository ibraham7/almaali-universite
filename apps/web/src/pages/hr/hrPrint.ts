import type { HrRow } from '../../api/hrRequests';
import { STATUS_TEXT } from '../../api/requests';
import { safeLabel } from '../../api/safeLabel';

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const STEP = { PENDING: 'بانتظار التوقيع', APPROVED: 'موافَق', REJECTED: 'مرفوض' } as const;

// نموذج ورقي للموظف؛ وللعمل الإضافي/الثانوي يظهر قسم «أمر الصرف» بعد الاعتماد.
export function printHrForm(r: HrRow) {
  const w = window.open('', '_blank', 'width=760,height=950');
  if (!w) return false;
  const row = (k: string, v: string) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`;
  const label = (f: HrRow['fields'][number], v: string) => f.options?.find((o) => o.value === v)?.label ?? v;
  const fields = r.fields.filter((f) => r.data[f.key] != null && r.data[f.key] !== '').map((f) => row(f.label, label(f, String(r.data[f.key])))).join('');
  const isPay = r.amount != null;
  w.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(r.number)}</title>
<style>body{font-family:Tahoma,Arial,sans-serif;padding:32px;color:#0b2540}h1{text-align:center;margin:0}h2{text-align:center;margin:4px 0 20px;font-weight:600}
table{width:100%;border-collapse:collapse;margin-bottom:18px}th,td{border:1px solid #999;padding:9px;text-align:right}th{width:30%;background:#f1f4f8}
.sig td,.sig th{text-align:center;width:auto;height:70px;vertical-align:top}.st{font-size:12px;display:block;margin-top:6px}.ok{color:#1b5e20}.no{color:#b00020}.amt{font-size:20px;font-weight:800}</style></head><body>
<h1>جامعة المعالي الخاصة</h1><h2>${esc(r.typeLabel)}</h2>
<table>${row('رقم الطلب', r.number)}${row('تاريخ التقديم', new Date(r.createdAt).toLocaleDateString('en-GB'))}${row('الموظف', r.employee)}${fields}${r.amount != null ? `<tr><th>${esc(r.amountLabel ?? 'المبلغ')}</th><td class="amt">${r.amount}</td></tr>` : ''}${r.note ? row('ملاحظات', r.note) : ''}${row('الحالة', STATUS_TEXT[r.status] ?? safeLabel(r.status))}</table>
${isPay ? `<h2>أمر صرف</h2><table>${row('المستفيد', r.employee)}<tr><th>المبلغ المقطوع</th><td class="amt">${r.amount}</td></tr>${row('حالة الأمر', r.status === 'APPROVED' ? 'معتمد — سُجّل مستحقاً ويُصرف بسند دفع' : r.status === 'REJECTED' ? 'مرفوض' : 'غير معتمد بعد')}${r.appliedNote ? row('التنفيذ', r.appliedNote) : ''}</table>` : ''}
<table class="sig"><tr>${r.steps.map((s) => `<th>${esc(s.label)}</th>`).join('')}<th>توقيع الموظف</th></tr>
<tr>${r.steps.map((s) => `<td><span class="${s.status === 'APPROVED' ? 'ok' : s.status === 'REJECTED' ? 'no' : ''}">${STEP[s.status]}</span><span class="st">${s.by ? esc(s.by) : ''}${s.at ? `<br>${new Date(s.at).toLocaleDateString('en-GB')}` : ''}${s.note ? `<br>${esc(s.note)}` : ''}</span></td>`).join('')}<td></td></tr></table>
<script>window.onload=function(){window.print()}</script></body></html>`);
  w.document.close();
  return true;
}
