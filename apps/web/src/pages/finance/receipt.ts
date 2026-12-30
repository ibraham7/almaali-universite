import { tr } from './i18n';
import { HTML_LANG, tTerm, tc } from '../../i18n';
import type { Receipt } from '../../api/finance';

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

// يفتح نافذة طباعة بوصل استلام دفعة (نسخة للطالب).
export function printReceipt(r: Receipt) {
  const w = window.open('', '_blank', 'width=720,height=900');
  if (!w) return false;
  const row = (k: string, v: string) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`;
  w.document.write(`<!doctype html><html ${HTML_LANG}><head><meta charset="utf-8"><title>${tr('receiptWithNumber', { number: esc(r.receiptNo ?? '') })}</title>
<style>body{font-family:Tahoma,Arial,sans-serif;padding:32px;color:#0b2540}h1{text-align:center;margin:0}h2{text-align:center;margin:4px 0 20px;font-weight:600}
table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:10px;text-align:start}th{width:34%;background:#f1f4f8}
.amt{font-size:22px;font-weight:800}.sig{display:flex;justify-content:space-between;margin-top:56px}.void{color:#b00020;text-align:center;font-size:22px;font-weight:800}</style></head><body>
<h1>${tc('almaaliPrivateUniversity')}</h1><h2>${tr('paymentReceipt')}</h2>${r.status === 'VOIDED' ? `<p class="void">${tr('void')}</p>` : ''}
<table>${row(tr('receiptNumber2'), r.receiptNo ?? '')}${row(tr('date'), new Date(r.paidAt).toLocaleDateString('en-GB'))}${row(tr('studentName'), r.studentName)}${row(tr('universityId'), r.universityId)}${row(tr('specialization'), tTerm(r.program))}${row(tr('semester'), tTerm(r.semester))}${row(tr('payment4'), `${tr('numberedPayment', { number: r.installmentNo })}${r.late ? ` (${tr('afterTheDeadline')})` : ''}`)}
<tr><th>${tr('amountReceived')}</th><td class="amt">${r.amount}</td></tr>${r.note ? row(tr('note'), r.note) : ''}${row(tr('receivedBy'), r.recordedBy)}</table>
<div class="sig"><span>${tr('recipientsSignature')}</span><span>${tr('universityStamp')}</span></div>
<script>window.onload=function(){window.print()}</script></body></html>`);
  w.document.close();
  return true;
}
