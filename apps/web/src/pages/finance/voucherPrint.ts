import type { PartyStatement, SupplyList, Voucher } from '../../api/finance';
import { PARTY_KIND, VOUCHER_KIND } from '../../api/finance';
import { safeLabel } from '../../api/safeLabel';

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const d = (iso: string) => new Date(iso).toLocaleDateString('en-GB');
const STYLE = `body{font-family:Tahoma,Arial,sans-serif;padding:30px;color:#0b2540}h1,h2{text-align:center;margin:3px}table{width:100%;border-collapse:collapse;margin:10px 0}th,td{border:1px solid #999;padding:7px 9px;text-align:right}th{background:#f1f4f8;width:auto}.k th{width:30%}.amt{font-size:22px;font-weight:800}.sig{display:flex;justify-content:space-between;margin-top:56px}.void{color:#b00020;text-align:center;font-size:22px;font-weight:800}`;
function open(title: string, body: string) {
  const w = window.open('', '_blank', 'width=900,height=1000');
  if (!w) return false;
  w.document.write(`<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLE}</style></head><body><h1>جامعة المعالي الخاصة</h1>${body}<script>window.onload=function(){window.print()}</script></body></html>`);
  w.document.close();
  return true;
}

// سند قبض/دفع/مستحق/سلفة بنسختين متطابقتين لتوقيع المستلم والمحاسب.
export function printVoucher(v: Voucher) {
  const row = (k: string, val: string) => `<tr><th>${k}</th><td>${esc(val)}</td></tr>`;
  const who = v.kind === 'RECEIPT' ? 'استلمنا من' : v.kind === 'PAYMENT' ? 'دفعنا إلى' : v.kind === 'ADVANCE' ? 'سلفة مصروفة إلى' : v.owedBy === 'UNIVERSITY' ? 'مستحق لـ' : 'مستحق على';
  return open(v.number, `<h2>${VOUCHER_KIND[v.kind]}</h2>${v.status === 'VOIDED' ? `<p class="void">ملغى — ${esc(v.voidReason ?? '')}</p>` : ''}
<table class="k">${row('رقم السند', v.number)}${row('التاريخ', d(v.date))}${row(who, v.partyName)}${row('التصنيف', v.category)}${row('البيان', v.description)}<tr><th>المبلغ</th><td class="amt">${v.amount}</td></tr>${row('طريقة الدفع', v.method)}${v.cashbox ? row('الصندوق', v.cashbox) : ''}${row('أصدره', v.createdByName ?? '')}</table>
<div class="sig"><span>توقيع المستلم: ..........</span><span>المحاسب: ..........</span><span>ختم الجامعة</span></div>`);
}

export function printPartyStatement(s: PartyStatement) {
  const eff = (n: number) => (n >= 0 ? `${n}` : `(${-n})`);
  return open(`كشف حساب ${s.party.name}`, `<h2>كشف حساب</h2><p>الطرف: <b>${esc(s.party.name)}</b> (${PARTY_KIND[s.party.kind] ?? safeLabel(s.party.kind)}) — تاريخ الإصدار: ${d(s.generatedAt)}</p>
<table><tr><th>التاريخ</th><th>رقم السند</th><th>النوع</th><th>البيان</th><th>المبلغ</th><th>الرصيد</th></tr>
<tr><td colspan="5">رصيد افتتاحي</td><td>${eff(s.opening)}</td></tr>
${s.lines.map((l) => `<tr><td>${d(l.date)}</td><td>${esc(l.number)}</td><td>${VOUCHER_KIND[l.kind]}${l.kind === 'DUE' ? (l.owedBy === 'UNIVERSITY' ? ' (على الجامعة)' : ' (على الطرف)') : ''}</td><td>${esc(l.category)} — ${esc(l.description)}</td><td>${l.amount}</td><td>${eff(l.balance)}</td></tr>`).join('')}
<tr><th colspan="5">الرصيد الختامي</th><th>${eff(s.closing)}</th></tr></table>
<table><tr><th>مقبوضات</th><th>مدفوعات</th><th>سلف</th><th>مستحقات على الطرف</th><th>مستحقات على الجامعة</th></tr><tr><td>${s.totals.receipts}</td><td>${s.totals.payments}</td><td>${s.totals.advances}</td><td>${s.totals.duesOnParty}</td><td>${s.totals.duesOnUniversity}</td></tr></table>
<p>الرصيد الموجب = الطرف مدين للجامعة، والرصيد بين القوسين = الجامعة مدينة للطرف.</p>${s.note ? `<p>${esc(s.note)}</p>` : ''}`);
}

export function printSupply(s: SupplyList, title: string) {
  return open('قائمة توريد', `<h2>كشف قائمة توريد الأقساط</h2><p>${esc(title)} — تاريخ الإصدار: ${d(s.generatedAt)}</p>
<table><tr><th>#</th><th>الرقم الجامعي</th><th>اسم الطالب</th><th>الدفعة</th><th>المبلغ</th><th>تاريخ السداد</th><th>الوصل</th><th>الصندوق</th></tr>
${s.rows.map((r) => `<tr><td>${r.n}</td><td>${esc(r.universityId)}</td><td>${esc(r.name)}</td><td>${r.installmentNo || 'على الحساب'}</td><td>${r.amount}</td><td>${d(r.paidAt)}</td><td>${esc(r.receiptNo ?? '')}</td><td>${esc(r.cashbox)}</td></tr>`).join('')}
<tr><th colspan="4">الإجمالي (${s.count} دفعة)</th><th colspan="4">${s.total}</th></tr></table>
<div class="sig"><span>أمين الصندوق: ..........</span><span>المحاسب: ..........</span><span>المدير المالي: ..........</span></div>`);
}

export function printOrder(o: import('../../api/finance').PayOrder) {
  const row = (k: string, v: string) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`;
  return open(o.number, `<h2>أمر صرف — ${esc(o.kindLabel)}</h2>
<table class="k">${row('رقم الأمر', o.number)}${row('التاريخ', d(o.createdAt))}${row('المستفيد', o.partyName)}${row('السبب/البيان', o.reason)}<tr><th>المبلغ</th><td class="amt">${o.amount}</td></tr>${row('أنشأه', o.createdByName ?? '')}${row('موافقة الإدارة', o.activatedAt ? `${o.status === 'REJECTED' ? 'مرفوض' : 'مفعّل'} — ${o.activatedByName ?? ''} — ${d(o.activatedAt)}` : 'غير مفعّل بعد')}${o.voucherNumber ? row('سند الدفع', o.voucherNumber) : ''}${o.decisionNote ? row('ملاحظة', o.decisionNote) : ''}</table>
<div class="sig"><span>مُعِدّ الأمر: ..........</span><span>الإدارة: ..........</span><span>المحاسب: ..........</span><span>المستلم: ..........</span></div>`);
}
