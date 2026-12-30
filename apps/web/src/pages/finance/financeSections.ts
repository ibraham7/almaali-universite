import { tNav } from '../../i18n';

// هيكل وحدة الشؤون المالية: أقسام رئيسية لكل منها صفحات فرعية. يظهر بالقائمة الجانبية (تحت «الشؤون المالية»)
// ويُعرض بصفحة /finance?tab=<صفحة>. بلا tab تظهر لوحة التحكم المالية.
// perms: صلاحيات العرض (يكفي واحدة) — الصفحة تُخفى من القائمة لمن لا يملك أياً منها.
export interface FinanceSub { id: string; label: string; perms: string[] }
export interface FinanceSection { id: string; label: string; subs: FinanceSub[] }

export const FINANCE_SECTIONS: FinanceSection[] = [
  {
    id: 'students', label: tNav('studentFinance'),
    subs: [
      { id: 'payments', label: tNav('studentPayments'), perms: ['finance.payments.view'] },
      { id: 'plan', label: tNav('installmentPlan'), perms: ['finance.payments.view', 'finance.installments.manage'] },
      { id: 'prices', label: tNav('creditHourPrices'), perms: ['finance.prices.view'] },
      { id: 'account', label: tNav('studentAccount'), perms: ['finance.accounts.view'] },
      { id: 'receivables', label: tNav('outstandingDues'), perms: ['finance.reports.view', 'finance.accounts.view'] },
      { id: 'adjustments', label: tNav('exemptionsAndDiscounts'), perms: ['finance.accounts.view', 'finance.adjustments.approve'] },
    ],
  },
  {
    id: 'treasury', label: tNav('cashBoxAndVouchers'),
    subs: [
      { id: 'vouchers', label: tNav('vouchersReceiptPaymentAdvances'), perms: ['finance.vouchers.view'] },
      { id: 'supply', label: tNav('supplyList'), perms: ['finance.reports.view', 'finance.payments.view'] },
      { id: 'statement', label: tNav('partyAccountStatement'), perms: ['finance.vouchers.view'] },
      { id: 'orders', label: tNav('disbursementOrdersGrantsAndBonuses'), perms: ['finance.orders.view'] },
    ],
  },
  {
    id: 'staff', label: tNav('employees'),
    subs: [
      { id: 'payroll', label: tNav('salariesTaxesAndAdvances'), perms: ['finance.payroll.view'] },
      { id: 'custody', label: tNav('financialCustody'), perms: ['finance.custody.view'] },
    ],
  },
  { id: 'assets', label: tNav('assetsAndHoldings'), subs: [{ id: 'assets', label: tNav('assetRegister'), perms: ['finance.assets.view'] }] },
  {
    id: 'purchasing', label: tNav('suppliersAndContracts'),
    subs: [
      { id: 'suppliers', label: tNav('suppliers'), perms: ['finance.suppliers.view'] },
      { id: 'contracts', label: tNav('contractsAndAgreements'), perms: ['finance.contracts.view'] },
    ],
  },
  {
    id: 'spending', label: tNav('expensesAndBudget'),
    subs: [
      { id: 'expenses', label: tNav('expenses'), perms: ['finance.expenses.view'] },
      { id: 'budget', label: tNav('budgetAndCashFlow'), perms: ['finance.budget.view'] },
    ],
  },
  { id: 'reports', label: tNav('reports'), subs: [{ id: 'reports', label: tNav('statisticsAndReports'), perms: ['finance.reports.view'] }] },
];

// ترتيب التبويبات القديم (/finance?tab=0..16) — لتبقى الروابط القديمة وروابط لوحة التحكم تعمل.
const LEGACY_TABS = ['payments', 'plan', 'prices', 'account', 'adjustments', 'reports', 'vouchers', 'statement', 'supply', 'orders', 'budget', 'payroll', 'assets', 'suppliers', 'contracts', 'expenses', 'custody'];

export const financeHref = (subId: string | number) => `/finance?tab=${typeof subId === 'number' ? LEGACY_TABS[subId] ?? '' : subId}`;

// الأقسام والصفحات التي يراها المستخدم بحسب صلاحياته (null = غير محمّلة بعد، أو مدير النظام: الكل).
export function financeSectionsFor(perms: Set<string> | null): FinanceSection[] {
  if (!perms) return FINANCE_SECTIONS;
  return FINANCE_SECTIONS
    .map((section) => ({ ...section, subs: section.subs.filter((sub) => sub.perms.some((key) => perms.has(key))) }))
    .filter((section) => section.subs.length > 0);
}

// القسم والصفحة الحاليان من عنوان الصفحة؛ null = لوحة التحكم.
export function resolveFinancePath(tab: string | null) {
  const id = tab && /^\d+$/.test(tab) ? LEGACY_TABS[Number(tab)] : tab;
  for (const section of FINANCE_SECTIONS) {
    const sub = section.subs.find((item) => item.id === id);
    if (sub) return { section, sub };
  }
  return null;
}
