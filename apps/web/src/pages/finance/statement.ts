import type { Account } from '../../api/finance';
import { ADJ_STATUS, ADJ_TYPES } from '../../api/finance';
import { safeLabel } from '../../api/safeLabel';

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const d = (iso: string) => new Date(iso).toLocaleDateString('en-GB');

// كشف الحساب المالي للطالب (للطباعة).
export function printStatement(a: Account) {
  const w = window.open('', '_blank', 'width=900,height=1000');
  if (!w) return false;
  const sem = a.semesters.map((s) => `
<h3>${esc(s.semester)}</h3>
<table><tr><th>الاستحقاقات</th><th>الإعفاءات/التخفيضات</th><th>المسدّد</th><th>الرصيد</th></tr><tr><td>${s.due}</td><td>${s.adjusted}</td><td>${s.paid}</td><td><b>${s.balance}</b></td></tr></table>
<table><tr><th colspan="4">الحركات</th></tr>
${s.charges.filter((c) => c.status === 'ACTIVE').map((c) => `<tr><td>استحقاق</td><td>${esc(c.description)}</td><td>${d(c.createdAt)}</td><td>${c.amount}</td></tr>`).join('')}
${s.adjustments.filter((x) => x.status === 'APPLIED').map((x) => `<tr><td>${ADJ_TYPES[x.type] ?? safeLabel(x.type)}</td><td>${esc(x.reason)} — ${esc(x.approvedByBody)}</td><td>${x.approvedAt}</td><td>-${x.amount}</td></tr>`).join('')}
${s.payments.filter((p) => p.status === 'ACTIVE').map((p) => `<tr><td>دفعة</td><td>${p.installmentNo ? `الدفعة ${p.installmentNo}` : 'على الحساب'} — ${esc(p.method)}${p.receiptNo ? ` — وصل ${esc(p.receiptNo)}` : ''}</td><td>${d(p.paidAt)}</td><td>-${p.amount}</td></tr>`).join('')}
</table>
${s.installments.length ? `<table><tr><th>الدفعة</th><th>آخر موعد</th><th>الحالة</th></tr>${s.installments.map((i) => `<tr><td>${i.number}</td><td>${i.dueDate}</td><td>${i.paid ? 'مسدّدة' : i.state === 'OVERDUE' ? 'متأخرة' : 'مستحقة'}</td></tr>`).join('')}</table>` : ''}`).join('');
  w.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>كشف حساب ${esc(a.student.universityId)}</title>
<style>body{font-family:Tahoma,Arial,sans-serif;padding:28px;color:#0b2540}h1,h2{text-align:center;margin:2px}h3{margin:18px 0 6px}table{width:100%;border-collapse:collapse;margin-bottom:8px}th,td{border:1px solid #999;padding:6px 8px;text-align:right}th{background:#f1f4f8}</style></head><body>
<h1>جامعة المعالي الخاصة</h1><h2>كشف حساب مالي</h2>
<p>الطالب: <b>${esc(a.student.name)}</b> — الرقم الجامعي: <b>${esc(a.student.universityId)}</b> — تاريخ الإصدار: ${d(a.generatedAt)}</p>
<table><tr><th>إجمالي الرسوم</th><th>الإعفاءات والتخفيضات</th><th>إجمالي المسدّد</th><th>الرصيد المتبقي</th></tr><tr><td>${a.totals.due}</td><td>${a.totals.adjusted}</td><td>${a.totals.paid}</td><td><b>${a.totals.balance}</b></td></tr></table>
${sem || '<p>لا حركات مالية.</p>'}
<script>window.onload=function(){window.print()}</script></body></html>`);
  w.document.close();
  return true;
}
export { ADJ_STATUS };
