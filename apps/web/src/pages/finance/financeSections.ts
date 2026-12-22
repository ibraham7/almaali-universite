// هيكل وحدة الشؤون المالية: أقسام رئيسية لكل منها صفحات فرعية. يظهر بالقائمة الجانبية (تحت «الشؤون المالية»)
// ويُعرض بصفحة /finance?tab=<صفحة>. بلا tab تظهر لوحة التحكم المالية.
// perms: صلاحيات العرض (يكفي واحدة) — الصفحة تُخفى من القائمة لمن لا يملك أياً منها.
export interface FinanceSub { id: string; label: string; perms: string[] }
export interface FinanceSection { id: string; label: string; subs: FinanceSub[] }

export const FINANCE_SECTIONS: FinanceSection[] = [
  {
    id: 'students', label: 'مالية الطلاب',
    subs: [
      { id: 'payments', label: 'سداد الطلاب', perms: ['finance.payments.view'] },
      { id: 'plan', label: 'خطة الدفعات', perms: ['finance.payments.view', 'finance.installments.manage'] },
      { id: 'prices', label: 'أسعار الساعات', perms: ['finance.prices.view'] },
      { id: 'account', label: 'حساب طالب', perms: ['finance.accounts.view'] },
      { id: 'receivables', label: 'الذمم المستحقة', perms: ['finance.reports.view', 'finance.accounts.view'] },
      { id: 'adjustments', label: 'الإعفاءات والحسومات', perms: ['finance.accounts.view', 'finance.adjustments.approve'] },
    ],
  },
  {
    id: 'treasury', label: 'الصندوق والسندات',
    subs: [
      { id: 'vouchers', label: 'السندات (قبض، دفع، سلف)', perms: ['finance.vouchers.view'] },
      { id: 'supply', label: 'قائمة التوريد', perms: ['finance.reports.view', 'finance.payments.view'] },
      { id: 'statement', label: 'كشف حساب طرف', perms: ['finance.vouchers.view'] },
      { id: 'orders', label: 'أوامر الصرف (منح ومكافآت)', perms: ['finance.orders.view'] },
    ],
  },
  {
    id: 'staff', label: 'الموظفون',
    subs: [
      { id: 'payroll', label: 'الرواتب والضرائب والسلف', perms: ['finance.payroll.view'] },
      { id: 'custody', label: 'العهد المالية', perms: ['finance.custody.view'] },
    ],
  },
  { id: 'assets', label: 'الأصول والموجودات', subs: [{ id: 'assets', label: 'سجل الموجودات (الأصول)', perms: ['finance.assets.view'] }] },
  {
    id: 'purchasing', label: 'الموردون والعقود',
    subs: [
      { id: 'suppliers', label: 'الموردون', perms: ['finance.suppliers.view'] },
      { id: 'contracts', label: 'العقود والاتفاقيات', perms: ['finance.contracts.view'] },
    ],
  },
  {
    id: 'spending', label: 'المصروفات والموازنة',
    subs: [
      { id: 'expenses', label: 'المصروفات', perms: ['finance.expenses.view'] },
      { id: 'budget', label: 'الموازنة والتدفق', perms: ['finance.budget.view'] },
    ],
  },
  { id: 'reports', label: 'التقارير', subs: [{ id: 'reports', label: 'الإحصاءات والتقارير', perms: ['finance.reports.view'] }] },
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
