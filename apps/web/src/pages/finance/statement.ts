import { tr } from './i18n';
import { HTML_LANG, tTerm, tc } from '../../i18n';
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
<h3>${esc(tTerm(s.semester))}</h3>
<table><tr><th>${tr('dues')}</th><th>${tr('exemptionsdiscounts')}</th><th>${tr('paid8')}</th><th>${tr('balance2')}</th></tr><tr><td>${s.due}</td><td>${s.adjusted}</td><td>${s.paid}</td><td><b>${s.balance}</b></td></tr></table>
<table><tr><th colspan="4">${tr('movements')}</th></tr>
${s.charges.filter((c) => c.status === 'ACTIVE').map((c) => `<tr><td>${tr('due')}</td><td>${esc(c.description)}</td><td>${d(c.createdAt)}</td><td>${c.amount}</td></tr>`).join('')}
${s.adjustments.filter((x) => x.status === 'APPLIED').map((x) => `<tr><td>${ADJ_TYPES[x.type] ?? safeLabel(x.type)}</td><td>${esc(tTerm(x.reason))} — ${esc(x.approvedByBody)}</td><td>${x.approvedAt}</td><td>-${x.amount}</td></tr>`).join('')}
${s.payments.filter((p) => p.status === 'ACTIVE').map((p) => `<tr><td>${tr('payment2')}</td><td>${p.installmentNo ? tr('paymentWithNumber', { number: p.installmentNo }) : tr('onAccount')} — ${esc(tTerm(p.method))}${p.receiptNo ? ` — ${tr('receiptWithNumber', { number: esc(p.receiptNo) })}` : ''}</td><td>${d(p.paidAt)}</td><td>-${p.amount}</td></tr>`).join('')}
</table>
${s.installments.length ? `<table><tr><th>${tr('payment4')}</th><th>${tr('deadline')}</th><th>${tr('status')}</th></tr>${s.installments.map((i) => `<tr><td>${i.number}</td><td>${i.dueDate}</td><td>${i.paid ? tr('paid3') : i.state === 'OVERDUE' ? tr('overdue') : tr('due3')}</td></tr>`).join('')}</table>` : ''}`).join('');
  w.document.write(`<!doctype html><html ${HTML_LANG}><head><meta charset="utf-8"><title>${tr('accountStatementOf', { name: esc(a.student.universityId) })}</title>
<style>body{font-family:Tahoma,Arial,sans-serif;padding:28px;color:#0b2540}h1,h2{text-align:center;margin:2px}h3{margin:18px 0 6px}table{width:100%;border-collapse:collapse;margin-bottom:8px}th,td{border:1px solid #999;padding:6px 8px;text-align:start}th{background:#f1f4f8}</style></head><body>
<h1>${tc('almaaliPrivateUniversity')}</h1><h2>${tr('financialAccountStatement')}</h2>
<p>${tr('student')}: <b>${esc(a.student.name)}</b> — ${tr('universityId')}: <b>${esc(a.student.universityId)}</b> — ${tr('issueDate')}: ${d(a.generatedAt)}</p>
<table><tr><th>${tr('totalFees')}</th><th>${tr('exemptionsAndDiscounts')}</th><th>${tr('totalPaid')}</th><th>${tr('remainingBalance2')}</th></tr><tr><td>${a.totals.due}</td><td>${a.totals.adjusted}</td><td>${a.totals.paid}</td><td><b>${a.totals.balance}</b></td></tr></table>
${sem || `<p>${tr('thereAreNoFinancialMovements')}</p>`}
<script>window.onload=function(){window.print()}</script></body></html>`);
  w.document.close();
  return true;
}
export { ADJ_STATUS };
