import { tNav } from '../../i18n';

// أقسام المكتبة: تظهر بالقائمة الجانبية لموظف المكتبة، وكتبويبات داخل الصفحة لمدير النظام. العنوان /library?tab=<قسم>.
export const LIBRARY_PATH = '/library';
export const LIB = { catalog: 'library.catalog.manage', loans: 'library.loans.manage', inventory: 'library.inventory.manage', reports: 'library.reports.view', settings: 'library.settings.manage' } as const;
export const LIBRARY_KEYS: string[] = Object.values(LIB);
export interface LibrarySection { id: string; label: string; note: string; perms: string[] }
export const LIBRARY_SECTIONS: LibrarySection[] = [
  { id: 'holdings', label: tNav('holdingsManagement'), note: tNav('booksThesesResearchPeriodicalsAndDigital'), perms: [LIB.catalog] },
  { id: 'classify', label: tNav('classificationAndIndexing'), note: tNav('categoriesAuthorsPublishersKeywordsAndShelf'), perms: [LIB.catalog] },
  { id: 'search', label: tNav('searchAndCatalog'), note: tNav('simpleAndAdvancedSearchWithItem'), perms: LIBRARY_KEYS },
  { id: 'loans', label: tNav('loansAndReturns'), note: tNav('recordLoansReturnsAndRenewalsAnd'), perms: [LIB.loans] },
  { id: 'requests', label: tNav('reservationsAndRequests'), note: tNav('bookReservationsExtensionRequestsAndDigital'), perms: [LIB.loans] },
  { id: 'members', label: tNav('members'), note: tNav('studentsFacultyMembersAndEmployeesAnd'), perms: [LIB.loans] },
  { id: 'inventory', label: tNav('inventoryAndCopies'), note: tNav('holdingsInventoryMissingAndDamagedCopies'), perms: [LIB.inventory] },
  { id: 'reports', label: tNav('reportsAndStatistics'), note: tNav('reportsOnHoldingsLoansAndThe'), perms: [LIB.reports] },
  { id: 'settings', label: tNav('librarySettings'), note: tNav('loanRenewalAndFinePoliciesAnd'), perms: [LIB.settings] },
];
export const libraryHref = (id: string, extra = '') => `${LIBRARY_PATH}?tab=${id}${extra}`;
export const librarySectionsFor = (has: (key: string) => boolean) => LIBRARY_SECTIONS.filter((s) => s.perms.some(has));
