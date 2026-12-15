import type { Receipt } from '../../api/finance';

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

// يفتح نافذة طباعة بوصل استلام دفعة (نسخة للطالب).
export function printReceipt(r: Receipt) {
  const w = window.open('', '_blank', 'width=720,height=900');
  if (!w) return false;
  const row = (k: string, v: string) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`;
  w.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>وصل ${esc(r.receiptNo ?? '')}</title>
<style>body{font-family:Tahoma,Arial,sans-serif;padding:32px;color:#0b2540}h1{text-align:center;margin:0}h2{text-align:center;margin:4px 0 20px;font-weight:600}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:10px;text-align:right}th{width:34%;background:#f1f4f8}
.amt{font-size:22px;font-weight:800}.sig{display:flex;justify-content:space-between;margin-top:56px}.void{color:#b00020;text-align:center;font-size:22px;font-weight:800}</style></head><body>
<h1>جامعة المعالي الخاصة</h1><h2>وصل استلام دفعة</h2>${r.status === 'VOIDED' ? '<p class="void">ملغى</p>' : ''}
<table>${row('رقم الوصل', r.receiptNo ?? '')}${row('التاريخ', new Date(r.paidAt).toLocaleDateString('en-GB'))}${row('اسم الطالب', r.studentName)}${row('الرقم الجامعي', r.universityId)}${row('الاختصاص', r.program)}${row('الفصل', r.semester)}${row('الدفعة', `الدفعة رقم ${r.installmentNo}${r.late ? ' (بعد الموعد)' : ''}`)}
<tr><th>المبلغ المستلم</th><td class="amt">${r.amount}</td></tr>${r.note ? row('ملاحظة', r.note) : ''}${row('المستلم', r.recordedBy)}</table>
<div class="sig"><span>توقيع المستلم: ..........</span><span>ختم الجامعة</span></div>
<script>window.onload=function(){window.print()}</script></body></html>`);
  w.document.close();
  return true;
}
