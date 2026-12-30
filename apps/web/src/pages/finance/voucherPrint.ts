import { tr } from './i18n';
import { HTML_LANG, tTerm, tc } from '../../i18n';
import type { PartyStatement, SupplyList, Voucher } from '../../api/finance';
import { PARTY_KIND, VOUCHER_KIND } from '../../api/finance';
import { safeLabel } from '../../api/safeLabel';

const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
const d = (iso: string) => new Date(iso).toLocaleDateString('en-GB');
const STYLE = `body{font-family:Tahoma,Arial,sans-serif;padding:30px;color:#0b2540}h1,h2{text-align:center;margin:3px}table{width:100%;border-collapse:collapse;margin:10px 0}th,td{border:1px solid #999;padding:7px 9px;text-align:start}th{background:#f1f4f8;width:auto}.k th{width:30%}.amt{font-size:22px;font-weight:800}.sig{display:flex;justify-content:space-between;margin-top:56px}.void{color:#b00020;text-align:center;font-size:22px;font-weight:800}`;
function open(title: string, body: string) {
  const w = window.open('', '_blank', 'width=900,height=1000');
  if (!w) return false;
  w.document.write(`<!doctype html><html ${HTML_LANG}><head><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLE}</style></head><body><h1>${tc('almaaliPrivateUniversity')}</h1>${body}<script>window.onload=function(){window.print()}</script></body></html>`);
  w.document.close();
  return true;
}

// سند قبض/دفع/مستحق/سلفة بنسختين متطابقتين لتوقيع المستلم والمحاسب.
export function printVoucher(v: Voucher) {
  const row = (k: string, val: string) => `<tr><th>${k}</th><td>${esc(val)}</td></tr>`;
  const who = v.kind === 'RECEIPT' ? tr('receivedFrom') : v.kind === 'PAYMENT' ? tr('paidTo') : v.kind === 'ADVANCE' ? tr('advancePaidTo') : v.owedBy === 'UNIVERSITY' ? tr('dueTo') : tr('dueFrom');
  return open(v.number, `<h2>${VOUCHER_KIND[v.kind]}</h2>${v.status === 'VOIDED' ? `<p class="void">${tr('void')} — ${esc(v.voidReason ?? '')}</p>` : ''}
<table class="k">${row(tr('voucherNumber'), v.number)}${row(tr('date'), d(v.date))}${row(who, v.partyName)}${row(tr('classification'), tTerm(v.category))}${row(tr('description2'), v.description)}<tr><th>${tr('amount')}</th><td class="amt">${v.amount}</td></tr>${row(tr('paymentMethod2'), tTerm(v.method))}${v.cashbox ? row(tr('cashbox'), v.cashbox) : ''}${row(tr('issuedBy'), v.createdByName ?? '')}</table>
<div class="sig"><span>${tr('recipientsSignature')}</span><span>${tr('accountant2')}</span><span>${tr('universityStamp')}</span></div>`);
}

export function printPartyStatement(s: PartyStatement) {
  const eff = (n: number) => (n >= 0 ? `${n}` : `(${-n})`);
  return open(tr('accountStatementOf', { name: s.party.name }), `<h2>${tr('accountStatement2')}</h2><p>${tr('party2')}: <b>${esc(s.party.name)}</b> (${PARTY_KIND[s.party.kind] ?? safeLabel(s.party.kind)}) — ${tr('issueDate')}: ${d(s.generatedAt)}</p>
<table><tr><th>${tr('date')}</th><th>${tr('voucherNumber')}</th><th>${tr('type')}</th><th>${tr('description2')}</th><th>${tr('amount')}</th><th>${tr('balance2')}</th></tr>
<tr><td colspan="5">${tr('openingBalance2')}</td><td>${eff(s.opening)}</td></tr>
${s.lines.map((l) => `<tr><td>${d(l.date)}</td><td>${esc(l.number)}</td><td>${VOUCHER_KIND[l.kind]}${l.kind === 'DUE' ? (l.owedBy === 'UNIVERSITY' ? ` (${tr('onTheUniversity')})` : ` (${tr('onTheParty')})`) : ''}</td><td>${esc(tTerm(l.category))} — ${esc(l.description)}</td><td>${l.amount}</td><td>${eff(l.balance)}</td></tr>`).join('')}
<tr><th colspan="5">${tr('closingBalance')}</th><th>${eff(s.closing)}</th></tr></table>
<table><tr><th>${tr('receipts')}</th><th>${tr('payments3')}</th><th>${tr('advances2')}</th><th>${tr('duesOnTheParty')}</th><th>${tr('duesOnTheUniversity')}</th></tr><tr><td>${s.totals.receipts}</td><td>${s.totals.payments}</td><td>${s.totals.advances}</td><td>${s.totals.duesOnParty}</td><td>${s.totals.duesOnUniversity}</td></tr></table>
<p>${tr('aPositiveBalanceMeansThePartyOwes')}</p>${s.note ? `<p>${esc(s.note)}</p>` : ''}`);
}

export function printSupply(s: SupplyList, title: string) {
  return open(tr('supplyList'), `<h2>${tr('installmentSupplyList')}</h2><p>${esc(title)} — ${tr('issueDate')}: ${d(s.generatedAt)}</p>
<table><tr><th>#</th><th>${tr('universityId')}</th><th>${tr('studentName')}</th><th>${tr('payment4')}</th><th>${tr('amount')}</th><th>${tr('paymentDate')}</th><th>${tr('receipt2')}</th><th>${tr('cashbox')}</th></tr>
${s.rows.map((r) => `<tr><td>${r.n}</td><td>${esc(r.universityId)}</td><td>${esc(r.name)}</td><td>${r.installmentNo || tr('onAccount')}</td><td>${r.amount}</td><td>${d(r.paidAt)}</td><td>${esc(r.receiptNo ?? '')}</td><td>${esc(r.cashbox)}</td></tr>`).join('')}
<tr><th colspan="4">${tr('totalOfPayments', { count: s.count })}</th><th colspan="4">${s.total}</th></tr></table>
<div class="sig"><span>${tr('cashier')}</span><span>${tr('accountant2')}</span><span>${tr('financeManager2')}</span></div>`);
}

export function printOrder(o: import('../../api/finance').PayOrder) {
  const row = (k: string, v: string) => `<tr><th>${k}</th><td>${esc(v)}</td></tr>`;
  return open(o.number, `<h2>${tr('paymentOrder')} — ${esc(o.kindLabel)}</h2>
<table class="k">${row(tr('orderNumber'), o.number)}${row(tr('date'), d(o.createdAt))}${row(tr('beneficiary'), o.partyName)}${row(tr('reasonDescription'), tTerm(o.reason))}<tr><th>${tr('amount')}</th><td class="amt">${o.amount}</td></tr>${row(tr('createdBy'), o.createdByName ?? '')}${row(tr('managementApproval'), o.activatedAt ? `${o.status === 'REJECTED' ? tr('rejected') : tr('activated')} — ${o.activatedByName ?? ''} — ${d(o.activatedAt)}` : tr('notActivatedYet'))}${o.voucherNumber ? row(tr('paymentVoucher'), o.voucherNumber) : ''}${o.decisionNote ? row(tr('note'), o.decisionNote) : ''}</table>
<div class="sig"><span>${tr('preparedBy')}</span><span>${tr('management')}</span><span>${tr('accountant2')}</span><span>${tr('recipient3')}</span></div>`);
}
