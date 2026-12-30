import { HTML_LANG, tc } from '../../i18n';
const esc = (v: string | number) => String(v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

// تُفتح النافذة لحظة الضغط، وإلا منعها المتصفح إن طال تحميل البيانات.
export const openPrint = () => window.open('', '_blank', 'width=1000,height=900');

// طباعة جدول بعنوان وسطر ذيل (مجاميع) للتقارير والكشوف.
export function printTable(title: string, headers: string[], rows: Array<Array<string | number>>, footer?: Array<string | number>, sign?: string[], w = openPrint()) {
  if (!w) return false;
  const style = 'body{font-family:Tahoma,Arial,sans-serif;padding:26px;color:#0b2540}h1,h2{text-align:center;margin:3px}table{width:100%;border-collapse:collapse;margin:12px 0;font-size:13px}th,td{border:1px solid #999;padding:6px 8px;text-align:start}th{background:#f1f4f8}tfoot td{font-weight:800;background:#f7f7f7}.sig{display:flex;justify-content:space-around;margin-top:50px}.sig div{border-top:1px solid #333;padding-top:6px;min-width:150px;text-align:center}';
  w.document.write(`<!doctype html><html ${HTML_LANG}><head><meta charset="utf-8"><title>${esc(title)}</title><style>${style}</style></head><body><h1>${tc('almaaliPrivateUniversity')}</h1><h2>${esc(title)}</h2><table><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>${footer ? `<tfoot><tr>${footer.map((c) => `<td>${esc(c)}</td>`).join('')}</tr></tfoot>` : ''}</table>${sign ? `<div class="sig">${sign.map((s) => `<div>${esc(s)}</div>`).join('')}</div>` : ''}<script>window.onload=function(){window.print()}</script></body></html>`);
  w.document.close();
  return true;
}
