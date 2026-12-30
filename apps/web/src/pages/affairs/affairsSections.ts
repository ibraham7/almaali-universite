import { tNav } from '../../i18n';

// أقسام وحدة شؤون الطلاب: تظهر بالقائمة الجانبية (تحت «شؤون الطلاب») وتُعرض بصفحة /affairs?tab=<id>.
export const AFFAIRS_SECTIONS = [
  { id: 'home', label: tNav('home') },
  { id: 'files', label: tNav('studentFiles') },
  { id: 'requests', label: tNav('studentRequests') },
  { id: 'services', label: tNav('studentServices') },
  { id: 'documents', label: tNav('documentsAndCertificates') },
  { id: 'referrals', label: tNav('transactionsAndReferrals') },
  { id: 'stuck', label: tNav('stalledTransactions') },
  { id: 'staff', label: tNav('staffAndTaskAssignment') },
  { id: 'reports', label: tNav('reportsAndStatistics') },
  { id: 'operations', label: tNav('operationsLog') },
  { id: 'settings', label: tNav('settingsAndPermissions') },
] as const;

export type AffairsSectionId = (typeof AFFAIRS_SECTIONS)[number]['id'];

// «المعاملات المتعثرة» لمدير النظام ومدير الوحدة فقط. مدير النظام يرى تسعة أقسام (بلا الموظفين والمتعثرة).
export const ADMIN_AFFAIRS_SECTION_IDS: ReadonlyArray<AffairsSectionId> = ['home', 'files', 'requests', 'services', 'documents', 'referrals', 'reports', 'operations', 'settings'];
// «الموظفون وتوزيع المهام» لموظفي الشؤون ومدير الوحدة فقط: مسجّل الجامعة العادي (بلا ملف شؤون) يرى بقية الأقسام للاطلاع والمتابعة.
export const affairsSectionsFor = (canManage: boolean, role?: string, isStaff = true) =>
  role === 'SYSTEM_ADMIN'
    ? AFFAIRS_SECTIONS.filter((section) => ADMIN_AFFAIRS_SECTION_IDS.includes(section.id))
    : AFFAIRS_SECTIONS.filter((section) => (section.id !== 'stuck' || canManage) && (section.id !== 'staff' || isStaff));

// وصف كل قسم (يظهر تحت العنوان).
export const AFFAIRS_SECTION_DESCRIPTIONS: Partial<Record<AffairsSectionId, string>> = {
  home: tNav('generalIndicatorsOnTheUnitsPerformance'),
  files: tNav('viewStudentFilesAndInformation'),
  requests: tNav('followUpRequestsAndTheirStatus'),
  services: tNav('viewTheDefinitionsAndRequirementsOf'),
  documents: tNav('followUpDocumentsAndManageTheir'),
  referrals: tNav('viewAndFollowUpTransactionsAnd'),
  reports: tNav('reportsOnUnitPerformanceAndCompleted'),
  operations: tNav('reviewTheOperationsCarriedOutIn'),
  settings: tNav('studentAffairsSettingsAndRolePermissions'),
};

// تنظيم القائمة الجانبية: «الرئيسية» أولاً ثم أربع مجموعات (كما اعتمدتها الجامعة). القسم غير الظاهر للمستخدم لا يظهر، والمجموعة الفارغة تختفي.
export const AFFAIRS_SECTION_GROUPS: ReadonlyArray<{ key: string; label: string; ids: ReadonlyArray<AffairsSectionId> }> = [
  { key: 'students', label: tNav('studentManagement'), ids: ['files', 'requests', 'services', 'documents'] },
  { key: 'work', label: tNav('workManagement'), ids: ['referrals', 'stuck', 'staff'] },
  { key: 'oversight', label: tNav('monitoringAndOversight'), ids: ['reports', 'operations'] },
  { key: 'config', label: tNav('administrationAndSetup'), ids: ['settings'] },
];
