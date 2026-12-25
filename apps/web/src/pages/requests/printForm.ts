import type { ReqRow } from '../../api/requests';
import { STATUS_TEXT } from '../../api/requests';
import { safeLabel } from '../../api/safeLabel';
import { courseLabel } from '../../api/courseCode';

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const STEP = { PENDING: 'بانتظار التوقيع', APPROVED: 'موافَق', REJECTED: 'مرفوض' } as const;

// نموذج ورقي موحّد: بيانات الطالب والطلب، ثم خانات توقيع كل جهة بحالتها.
export function printRequestForm(r: ReqRow) {
  const w = window.open('', '_blank', 'width=760,height=950');
  if (!w) return false;
  const row = (k: string, v: string) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`;
  const courses = (r.data.courses ?? []).map((c) => courseLabel(c.code, c.name)).join('، ');
  w.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(r.number)}</title>
<style>body{font-family:Tahoma,Arial,sans-serif;padding:32px;color:#0b2540}h1{text-align:center;margin:0}h2{text-align:center;margin:4px 0 20px;font-weight:600}
table{width:100%;border-collapse:collapse;margin-bottom:18px}th,td{border:1px solid #999;padding:9px;text-align:right}th{width:30%;background:#f1f4f8}
.sig td,.sig th{text-align:center;width:auto;height:70px;vertical-align:top}.st{font-size:12px;display:block;margin-top:6px}.ok{color:#1b5e20}.no{color:#b00020}.stamp{text-align:center;font-weight:800;margin:10px 0}</style></head><body>
<h1>جامعة المعالي الخاصة</h1><h2>${esc(r.typeLabel)}</h2>
<table>${row('رقم الطلب', r.number)}${row('تاريخ التقديم', new Date(r.createdAt).toLocaleDateString('en-GB'))}${row('اسم الطالب', r.studentName ?? '')}${row('الرقم الجامعي', r.universityId ?? '')}${row('الاختصاص', r.program ?? '')}${r.data.kindLabel ? row('نوع الدورة', r.data.kindLabel) : ''}${courses ? row('المقررات', courses) : ''}${r.note ? row('ملاحظات الطالب', r.note) : ''}${row('الحالة', STATUS_TEXT[r.status] ?? safeLabel(r.status))}${r.appliedNote ? row('التنفيذ', r.appliedNote) : ''}</table>
<table class="sig"><tr>${r.steps.map((s) => `<th>${esc(s.label)}</th>`).join('')}</tr>
<tr>${r.steps.map((s) => `<td><span class="${s.status === 'APPROVED' ? 'ok' : s.status === 'REJECTED' ? 'no' : ''}">${STEP[s.status]}</span><span class="st">${s.by ? esc(s.by) : ''}${s.at ? `<br>${new Date(s.at).toLocaleDateString('en-GB')}` : ''}${s.note ? `<br>${esc(s.note)}` : ''}</span></td>`).join('')}</tr></table>
<p class="stamp">ختم الجامعة: ..........</p>
<script>window.onload=function(){window.print()}</script></body></html>`);
  w.document.close();
  return true;
}
