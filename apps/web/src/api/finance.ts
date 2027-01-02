import { tApi, tTerm } from '../i18n';
import { apiClient } from './client';

// حدود الدفعة لهذا الطالب. max = null: رسوم الفصل لم تُعرف بعد فلا سقف.
export interface PayLimits { min: number; max: number | null; settled: boolean; blocked: 'EARLIER_FIRST' | 'FEES_UNKNOWN' | null }
export interface Installment { number: number; minAmount: number; dueDate: string; requiredForRegistration: boolean }
export interface InstallmentStatus extends Installment { limits: PayLimits; settled: boolean; paid: boolean; excepted: boolean; paidAmount: number | null; paidAt: string | null; late: boolean; paymentId: string | null; receiptNo: string | null; state: 'PAID' | 'DUE' | 'OVERDUE' }
export interface Clearance { hasPlan: boolean; installments: InstallmentStatus[]; registrationCleared: boolean; message: string | null; semester?: string | null }
export interface FinSemester { id: string; nameAr: string; yearName: string; planName: string | null; programId: string | null; programName: string | null; collegeName: string | null; departmentName: string | null; hasPlan: boolean }
export const semLabel = (s: FinSemester) => [s.collegeName, s.departmentName, tTerm(s.programName), tTerm(s.yearName), tTerm(s.nameAr)].filter(Boolean).join(' — ');
export interface Receipt { id: string; receiptNo: string | null; status: string; studentName: string; universityId: string; program: string; semester: string; installmentNo: number; amount: number; paidAt: string; late: boolean; note: string | null; recordedBy: string }
export interface PayRow { id: string; universityId: string; name: string; status: string; cleared: boolean; installments: Array<{ number: number; limits: PayLimits; settled: boolean; paid: boolean; excepted: boolean; amount: number | null; late: boolean; paymentId: string | null }> }
export interface PayList { plan: Installment[]; total: number; rows: PayRow[]; summary: Array<{ number: number; paid: number; total: number }> }
export interface RecordBody { studentId?: string; universityId?: string; semesterId: string; installmentNo: number; amount: number; paidAt?: string; receiptNo?: string; note?: string; allowLate?: boolean; method?: string; cashboxId?: string }

export const financeApi = {
  semesters: async () => (await apiClient.get<FinSemester[]>('/finance/semesters')).data,
  plan: async (semesterId: string) => (await apiClient.get<Installment[]>(`/finance/plan/${semesterId}`)).data,
  savePlan: async (semesterIds: string[], installments: Installment[]) => (await apiClient.put<{ semesters: number }>('/finance/plan', { semesterIds, installments })).data,
  list: async (params: { semesterId: string; installmentNo?: number; status?: string; search?: string }) => (await apiClient.get<PayList>('/finance/payments', { params })).data,
  record: async (body: RecordBody) => (await apiClient.post<{ id: string; late: boolean; activated: boolean; reason: string | null }>('/finance/payments', body)).data,
  voidPayment: async (id: string, reason: string) => (await apiClient.post(`/finance/payments/${id}/void`, { reason })).data,
  receipt: async (id: string) => (await apiClient.get<Receipt>(`/finance/payments/${id}/receipt`)).data,
  mine: async () => (await apiClient.get<Clearance>('/finance/mine')).data,
};

export type PriceScope = 'UNIVERSITY' | 'COLLEGE' | 'DEPARTMENT' | 'PROGRAM';
export interface PriceRow { id: string; scopeType: PriceScope; scopeId: string | null; scopeName: string; levelNumber: number | null; pricePerHour: number; effectiveFrom: string; note: string | null; cancelled: boolean; cancelReason: string | null; createdBy: string; createdAt: string; cancelledBy: string; isCurrent: boolean; isFuture: boolean }
export interface PriceOptions { colleges: Array<{ id: string; nameAr: string }>; departments: Array<{ id: string; nameAr: string; collegeId: string }>; programs: Array<{ id: string; nameAr: string; departmentId: string | null; collegeId: string | null }> }
export interface AccountSemester { semesterId: string; semester: string; due: number; adjusted: number; paid: number; balance: number; installments: InstallmentStatus[]; registrationCleared: boolean;
  charges: Array<{ id: string; kind: string; description: string; credits: number | null; unitPrice: number | null; amount: number; status: string; voidReason: string | null; createdAt: string }>;
  adjustments: Array<{ id: string; type: string; amount: number; percent: number | null; reason: string; approvedByBody: string; approvalRef: string | null; approvedAt: string; status: string; decisionNote: string | null }>;
  payments: Array<{ id: string; installmentNo: number; amount: number; paidAt: string; method: string; receiptNo: string | null; late: boolean; status: string; voidReason: string | null }> }
export interface Account { student: { id: string; universityId: string; name: string; status: string }; totals: { due: number; adjusted: number; paid: number; balance: number }; semesters: AccountSemester[]; generatedAt: string }
export interface AdjustmentRow { id: string; studentId: string; universityId: string; studentName: string; semester: string; type: string; amount: number; percent: number | null; reason: string; approvedByBody: string; approvalRef: string | null; approvedAt: string; status: string; requestedBy: string; decidedBy: string; decisionNote: string | null; createdAt: string }
export interface Cashbox { id: string; name: string; isActive: boolean }
export interface DistRow { id: string; name: string; due: number; adjusted: number; collected: number; balance: number }
export interface Summary { totals: { due: number; collected: number; adjusted: number; outstanding: number; overdue: number; overdueStudents: number }; bySemester: DistRow[]; byCollege: DistRow[]; byDepartment: DistRow[]; byProgram: DistRow[] }
export interface CollectionReport { count: number; total: number; voided: number; byMethod: Array<{ method: string; total: number }>; rows: Array<{ id: string; receiptNo: string | null; paidAt: string; universityId: string; studentName: string; semester: string; installmentNo: number; amount: number; method: string; cashbox: string; status: string; late: boolean }> }
export interface CashboxReport { rows: Array<{ cashbox: string; day: string; received: number; paid: number; voided: number; count: number }>; totals: Array<{ cashbox: string; received: number; paid: number; balance: number }> }

export const PAY_METHODS: Record<string, string> = { CASH: tApi('cash'), BANK_TRANSFER: tApi('bankTransfer'), CHEQUE: tApi('cheque'), CARD: tApi('card') };
export const ADJ_TYPES: Record<string, string> = { EXEMPTION_FULL: tApi('fullWaiver'), EXEMPTION_PARTIAL: tApi('partialWaiver'), DISCOUNT: tApi('discount'), SETTLEMENT: tApi('settlement') };
export const ADJ_STATUS: Record<string, string> = { PENDING: tApi('waitingForApproval'), APPLIED: tApi('approvedAndApplied'), REJECTED: tApi('rejected'), VOIDED: tApi('cancelled') };

export const financeFileApi = {
  priceOptions: async () => (await apiClient.get<PriceOptions>('/finance/prices/options')).data,
  prices: async () => (await apiClient.get<PriceRow[]>('/finance/prices')).data,
  createPrice: async (b: { scopeType: PriceScope; scopeId?: string | null; levelNumber?: number | null; pricePerHour: number; effectiveFrom: string; note?: string }) => (await apiClient.post('/finance/prices', b)).data,
  cancelPrice: async (id: string, reason: string) => (await apiClient.post(`/finance/prices/${id}/cancel`, { reason })).data,
  searchStudents: async (q: string) => (await apiClient.get<Array<{ id: string; universityId: string; name: string; semesterId: string | null }>>('/finance/students/search', { params: { q } })).data,
  account: async (studentId: string) => (await apiClient.get<Account>(`/finance/account/${studentId}`)).data,
  accountMine: async () => (await apiClient.get<Account>('/finance/account/mine')).data,
  tuition: async (studentId: string, semesterId: string) => (await apiClient.post<{ amount: number; credits: number; unchanged: boolean }>('/finance/charges/tuition', { studentId, semesterId })).data,
  tuitionBulk: async (semesterId: string) => (await apiClient.post<{ total: number; generated: number; failedCount: number; failed: Array<{ universityId: string; error: string }> }>('/finance/charges/tuition-bulk', { semesterId })).data,
  addCharge: async (b: { studentId: string; semesterId: string; kind: string; description: string; amount: number }) => (await apiClient.post('/finance/charges', b)).data,
  voidCharge: async (id: string, reason: string) => (await apiClient.post(`/finance/charges/${id}/void`, { reason })).data,
  adjustments: async (status?: string) => (await apiClient.get<AdjustmentRow[]>('/finance/adjustments', { params: { status } })).data,
  requestAdjustment: async (b: object) => (await apiClient.post<{ id: string; amount: number }>('/finance/adjustments', b)).data,
  decideAdjustment: async (id: string, approve: boolean, note?: string) => (await apiClient.post(`/finance/adjustments/${id}/decide`, { approve, note })).data,
  voidAdjustment: async (id: string, reason: string) => (await apiClient.post(`/finance/adjustments/${id}/void`, { reason })).data,
  cashboxes: async () => (await apiClient.get<Cashbox[]>('/finance/cashboxes')).data,
  createCashbox: async (name: string) => (await apiClient.post('/finance/cashboxes', { name })).data,
  toggleCashbox: async (id: string) => (await apiClient.post(`/finance/cashboxes/${id}/toggle`)).data,
  summary: async (params: { semesterId?: string; collegeId?: string }) => (await apiClient.get<Summary>('/finance/reports/summary', { params })).data,
  collection: async (params: { from?: string; to?: string; cashboxId?: string; method?: string; semesterId?: string }) => (await apiClient.get<CollectionReport>('/finance/reports/collection', { params })).data,
  cashboxReport: async (params: { from?: string; to?: string }) => (await apiClient.get<CashboxReport>('/finance/reports/cashboxes', { params })).data,
};

export type VoucherKind = 'RECEIPT' | 'PAYMENT' | 'DUE' | 'ADVANCE';
export const VOUCHER_KIND: Record<VoucherKind, string> = { RECEIPT: tApi('receiptVoucher'), PAYMENT: tApi('paymentVoucher'), DUE: tApi('amountDue'), ADVANCE: tApi('advance') };
export const PARTY_KIND: Record<string, string> = { STUDENT: tApi('student'), EMPLOYEE: tApi('employee'), TEACHER: tApi('instructor'), CLIENT: tApi('client'), FUNDER: tApi('sponsor'), SUPPLIER: tApi('supplier') };
export interface Party { id: string; kind: string; name: string; phone: string | null; refId: string | null; note: string | null; isActive: boolean }
export interface Voucher { id: string; number: string; kind: VoucherKind; partyId: string | null; partyName: string; category: string; owedBy: string | null; amount: number; method: string; cashboxId: string | null; cashbox?: string | null; date: string; description: string; status: 'ACTIVE' | 'VOIDED'; voidReason: string | null; createdByName: string | null }
export interface PartyStatement { party: Party; opening: number; closing: number; generatedAt: string; note: string | null; totals: { receipts: number; payments: number; advances: number; duesOnParty: number; duesOnUniversity: number }; lines: Array<{ id: string; number: string; date: string; kind: VoucherKind; owedBy: string | null; amount: number; category: string; description: string; effect: number; balance: number }> }
export interface SupplyList { rows: Array<{ n: number; universityId: string; name: string; installmentNo: number; amount: number; paidAt: string; receiptNo: string | null; method: string; cashbox: string }>; total: number; count: number; generatedAt: string }
export const voucherApi = {
  parties: async (params: object) => (await apiClient.get<Party[]>('/finance/parties', { params })).data,
  saveParty: async (id: string | null, body: object) => (id ? (await apiClient.put<Party>(`/finance/parties/${id}`, body)).data : (await apiClient.post<Party>('/finance/parties', body)).data),
  statement: async (id: string, params: object) => (await apiClient.get<PartyStatement>(`/finance/parties/${id}/statement`, { params })).data,
  list: async (params: object) => (await apiClient.get<{ total: number; rows: Voucher[] }>('/finance/vouchers', { params })).data,
  create: async (body: object) => (await apiClient.post<Voucher>('/finance/vouchers', body)).data,
  get: async (id: string) => (await apiClient.get<Voucher>(`/finance/vouchers/${id}`)).data,
  void: async (id: string, reason: string) => (await apiClient.post(`/finance/vouchers/${id}/void`, { reason })).data,
  supply: async (params: object) => (await apiClient.get<SupplyList>('/finance/reports/supply-list', { params })).data,
};

export interface PayOrder { id: string; number: string; kind: string; kindLabel: string; partyId: string; partyName: string; amount: number; reason: string; status: 'PENDING' | 'ACTIVATED' | 'PAID' | 'REJECTED' | 'VOIDED'; createdByName: string | null; activatedByName: string | null; activatedAt: string | null; decisionNote: string | null; voucherNumber: string | null; createdAt: string; paidAt: string | null }
export const ORDER_STATUS: Record<string, [string, 'default' | 'warning' | 'info' | 'success' | 'error']> = { PENDING: [tApi('waitingForActivationByTheAdministration'), 'warning'], ACTIVATED: [tApi('activatedReadyForPayment'), 'info'], PAID: [tApi('paidOut'), 'success'], REJECTED: [tApi('rejected'), 'error'], VOIDED: [tApi('cancelled'), 'default'] };
export const orderApi = {
  kinds: async () => (await apiClient.get<Array<{ value: string; label: string }>>('/finance/orders/kinds')).data,
  list: async (params: object) => (await apiClient.get<{ total: number; rows: PayOrder[] }>('/finance/orders', { params })).data,
  create: async (body: object) => (await apiClient.post<PayOrder[]>('/finance/orders', body)).data,
  activate: async (id: string) => (await apiClient.post(`/finance/orders/${id}/activate`)).data,
  reject: async (id: string, note: string) => (await apiClient.post(`/finance/orders/${id}/reject`, { note })).data,
  pay: async (id: string, body: object) => (await apiClient.post<{ voucherNumber: string }>(`/finance/orders/${id}/pay`, body)).data,
  void: async (id: string, note: string) => (await apiClient.post(`/finance/orders/${id}/void`, { note })).data,
};

export type BudgetHealth = 'OK' | 'NEAR' | 'OVER';
export interface BudgetRow { id: string | null; category: string; unitId: string; unitName: string; note: string | null; ceiling: number; health: BudgetHealth; planned: number; actual: number; remaining: number; pct: number | null }
export interface BudgetSide { rows: BudgetRow[]; planned: number; actual: number }
export interface BudgetUnit { id: string; name: string; isActive: boolean; collegeId: string | null }
export interface BudgetReport { year: number; status: 'DRAFT' | 'APPROVED'; alertPercent: number; approvedByName: string | null; createdByName: string | null; units: BudgetUnit[]; revenue: BudgetSide; expense: BudgetSide; surplusPlanned: number; surplusActual: number; overCount: number; nearCount: number }
export interface CashFlow { year: number; months: Array<{ month: string; inflow: number; outflow: number; net: number; balance: number }>; totals: { inflow: number; outflow: number } }
export interface SalaryRow { partyId: string; name: string; kind: string; basic: number | null; allowances: number | null; taxRate: number | null; isActive: boolean }
export interface PayrollRunRow { id: string; month: string; status: 'DRAFT' | 'APPROVED'; count: number; net: number; createdByName: string | null; approvedByName: string | null }
export interface PayrollLineRow { id: string; partyId: string; name: string; kind: string; basic: number; allowances: number; gross: number; tax: number; advanceRecovery: number; otherDeductions: number; net: number; advanceBalance: number; details?: Array<{ name: string; amount: number; effect: string }> | null }
export interface PayrollSheet { id: string; month: string; status: 'DRAFT' | 'APPROVED'; createdByName: string | null; approvedByName: string | null; lines: PayrollLineRow[]; totals: { gross: number; tax: number; advanceRecovery: number; otherDeductions: number; net: number } }
export interface TaxStatement { year: number; rows: Array<{ partyId: string; name: string; kind: string; months: number; gross: number; tax: number; net: number }>; totals: { gross: number; tax: number; net: number } }
export interface AdvancesSheet { rows: Array<{ partyId: string; name: string; loan: number; advance: number; repaid: number; remaining: number }>; totals: { loan: number; advance: number; repaid: number; remaining: number } }
export const budgetApi = {
  budget: async (year: number, unit?: string) => (await apiClient.get<BudgetReport>('/finance/budget', { params: { year, unit } })).data,
  approveYear: async (year: number) => (await apiClient.post<BudgetReport>(`/finance/budget/${year}/approve`)).data,
  reopenYear: async (year: number, reason: string) => (await apiClient.post<BudgetReport>(`/finance/budget/${year}/reopen`, { reason })).data,
  setAlert: async (year: number, percent: number) => (await apiClient.post(`/finance/budget/${year}/alert`, { percent })).data,
  addUnit: async (name: string) => (await apiClient.post('/finance/budget-units', { name })).data,
  syncColleges: async () => (await apiClient.post<{ added: number }>('/finance/budget-units/sync-colleges')).data,
  setUnitActive: async (id: string, isActive: boolean) => (await apiClient.post(`/finance/budget-units/${id}/active`, { isActive })).data,
  saveLine: async (body: object) => (await apiClient.post('/finance/budget/lines', body)).data,
  deleteLine: async (id: string) => (await apiClient.delete(`/finance/budget/lines/${id}`)).data,
  cashflow: async (year: number) => (await apiClient.get<CashFlow>('/finance/reports/cashflow', { params: { year } })).data,
  salaries: async () => (await apiClient.get<SalaryRow[]>('/finance/salaries')).data,
  saveSalary: async (partyId: string, body: object) => (await apiClient.put(`/finance/salaries/${partyId}`, body)).data,
  runs: async () => (await apiClient.get<PayrollRunRow[]>('/finance/payroll')).data,
  createRun: async (month: string) => (await apiClient.post<PayrollSheet>('/finance/payroll', { month })).data,
  run: async (id: string) => (await apiClient.get<PayrollSheet>(`/finance/payroll/${id}`)).data,
  saveLineDeductions: async (lineId: string, body: object) => (await apiClient.put<PayrollSheet>(`/finance/payroll/lines/${lineId}`, body)).data,
  approve: async (id: string) => (await apiClient.post<PayrollSheet>(`/finance/payroll/${id}/approve`)).data,
  deleteRun: async (id: string) => (await apiClient.delete(`/finance/payroll/${id}`)).data,
  tax: async (year: number) => (await apiClient.get<TaxStatement>('/finance/reports/tax', { params: { year } })).data,
  advances: async () => (await apiClient.get<AdvancesSheet>('/finance/reports/advances')).data,
};

export type AssetStatus = 'IN_USE' | 'MAINTENANCE' | 'OUT_OF_SERVICE' | 'DISPOSED';
export interface AssetRow { id: string; code: string; name: string; category: string; location: string | null; building: string | null; collegeId: string | null; departmentId: string | null; collegeName: string | null; departmentName: string | null; supplierName: string | null; custodian: string | null; serialNo: string | null; quantity: number; unitCost: number; total: number; acquiredAt: string; usefulLifeYears: number | null; status: AssetStatus; disposedAt: string | null; disposeReason: string | null; requestNumber: string | null; note: string | null; depreciation: number; book: number }
export interface AssetList { rows: AssetRow[]; byCategory: Array<{ category: string; items: number; total: number; book: number }>; byCollege: Array<{ name: string; items: number; total: number; book: number }>; totals: { items: number; cost: number; book: number } }
export interface AssetDetail { id: string; code: string; name: string; category: string; status: AssetStatus; place: string; supplier: { name: string; code: string } | null; custodian: string | null; serialNo: string | null; quantity: number; unitCost: number; total: number; requestNumber: string | null; note: string | null; acquiredAt: string; disposeReason: string | null; collegeId: string | null; departmentId: string | null; building: string | null; location: string | null; supplierId: string | null; usefulLifeYears: number | null; maintenanceCost: number; events: Array<{ id: string; kind: string; fromLabel: string | null; toLabel: string | null; note: string | null; byName: string | null; at: string }>; maintenance: Array<{ id: string; kind: string; description: string; vendor: string | null; cost: number | null; openedAt: string; closedAt: string | null; result: string | null; byName: string | null }> }
export interface AssetOptions { colleges: Array<{ id: string; name: string; departments: Array<{ id: string; name: string }> }>; suppliers: Array<{ id: string; code: string; name: string }> }
export const assetApi = {
  categories: async () => (await apiClient.get<string[]>('/finance/assets/categories')).data,
  options: async () => (await apiClient.get<AssetOptions>('/finance/assets/options')).data,
  list: async (params: object) => (await apiClient.get<AssetList>('/finance/assets', { params })).data,
  get: async (id: string) => (await apiClient.get<AssetDetail>(`/finance/assets/${id}`)).data,
  create: async (body: object) => (await apiClient.post('/finance/assets', body)).data,
  update: async (id: string, body: object) => (await apiClient.put(`/finance/assets/${id}`, body)).data,
  transfer: async (id: string, body: object) => (await apiClient.post<AssetDetail>(`/finance/assets/${id}/transfer`, body)).data,
  setStatus: async (id: string, body: object) => (await apiClient.post<AssetDetail>(`/finance/assets/${id}/status`, body)).data,
  openMaintenance: async (id: string, body: object) => (await apiClient.post<AssetDetail>(`/finance/assets/${id}/maintenance`, body)).data,
  closeMaintenance: async (mid: string, body: object) => (await apiClient.post<AssetDetail>(`/finance/asset-maintenance/${mid}/close`, body)).data,
  dispose: async (id: string, reason: string) => (await apiClient.post<AssetDetail>(`/finance/assets/${id}/dispose`, { reason })).data,
};

export interface SupplierRow { id: string; code: string; name: string; category: string; contactName: string | null; phone: string | null; email: string | null; address: string | null; taxNo: string | null; note: string | null; isActive: boolean; partyId: string; owed: number; rating: number | null; ratingCount: number }
export interface SupplierLedger {
  supplier: Omit<SupplierRow, 'owed' | 'rating' | 'ratingCount'>; owed: number;
  orders: Array<{ id: string; number: string; description: string; amount: number; date: string; expectedDate: string | null; status: 'OPEN' | 'RECEIVED' | 'CANCELLED'; requestNumber: string | null }>;
  invoices: Array<{ id: string; invoiceNo: string; amount: number; date: string; dueDate: string | null; description: string; category: string; dueVoucher: string | null }>;
  statement: { opening: number; closing: number; lines: Array<{ number: string; date: string; category: string; description: string; kind: string; amount: number; owedBy: string | null; balance: number }> };
  ratings: Array<{ id: string; scores: Record<string, number>; average: number; note: string | null; byName: string | null; createdAt: string }>;
  contracts: Array<{ id: string; number: string; title: string; status: string; endDate: string; value: number }>;
}
export interface ContractRow { id: string; number: string; title: string; type: string; typeLabel: string; counterparty: string; supplierId: string | null; startDate: string; endDate: string; value: number; paymentTerms: string | null; status: 'DRAFT' | 'ACTIVE' | 'TERMINATED'; state: 'DRAFT' | 'ACTIVE' | 'EXPIRING' | 'EXPIRED' | 'TERMINATED'; daysLeft: number; alertDays: number; note: string | null; createdByName: string | null; approvedByName: string | null; terminateReason: string | null; committed: number; paid: number; remaining: number }
export interface ContractDetail extends ContractRow {
  supplier: { id: string; name: string; code: string } | null;
  events: Array<{ id: string; kind: string; note: string | null; newEndDate: string | null; newValue: number | null; byName: string | null; at: string }>;
  obligations: Array<{ id: string; title: string; amount: number; dueDate: string; paidAt: string | null; voucherNumber: string | null; overdue: boolean }>;
}
export interface ContractAlerts { contracts: ContractRow[]; obligations: Array<{ id: string; contractId: string; number: string; contract: string; counterparty: string; title: string; amount: number; dueDate: string; overdue: boolean }> }
export interface FileMeta { id: string; fileName: string; mimeType: string; sizeBytes: number; uploadedByName: string | null; createdAt: string }
export const procApi = {
  supplierCats: async () => (await apiClient.get<string[]>('/finance/suppliers/categories')).data,
  suppliers: async (params: object) => (await apiClient.get<SupplierRow[]>('/finance/suppliers', { params })).data,
  supplier: async (id: string) => (await apiClient.get<SupplierLedger>(`/finance/suppliers/${id}`)).data,
  saveSupplier: async (id: string | null, body: object) => (id ? await apiClient.put(`/finance/suppliers/${id}`, body) : await apiClient.post('/finance/suppliers', body)).data,
  criteria: async () => (await apiClient.get<Array<{ id: string; name: string; isActive: boolean }>>('/finance/suppliers/criteria')).data,
  saveCriterion: async (body: object) => (await apiClient.post('/finance/suppliers/criteria', body)).data,
  createOrder: async (id: string, body: object) => (await apiClient.post(`/finance/suppliers/${id}/orders`, body)).data,
  orderStatus: async (id: string, status: string) => (await apiClient.post(`/finance/purchase-orders/${id}/status`, { status })).data,
  createInvoice: async (id: string, body: object) => (await apiClient.post(`/finance/suppliers/${id}/invoices`, body)).data,
  rate: async (id: string, body: object) => (await apiClient.post(`/finance/suppliers/${id}/ratings`, body)).data,
  contractTypes: async () => (await apiClient.get<Array<{ value: string; label: string }>>('/finance/contracts/types')).data,
  contracts: async (params: object) => (await apiClient.get<ContractRow[]>('/finance/contracts', { params })).data,
  contract: async (id: string) => (await apiClient.get<ContractDetail>(`/finance/contracts/${id}`)).data,
  alerts: async () => (await apiClient.get<ContractAlerts>('/finance/contracts/alerts')).data,
  saveContract: async (id: string | null, body: object) => (id ? await apiClient.put(`/finance/contracts/${id}`, body) : await apiClient.post('/finance/contracts', body)).data,
  contractAction: async (id: string, action: 'approve' | 'renew' | 'amend' | 'terminate' | 'obligations', body: object = {}) => (await apiClient.post<ContractDetail>(`/finance/contracts/${id}/${action}`, body)).data,
  deleteObligation: async (id: string) => (await apiClient.delete(`/finance/contract-obligations/${id}`)).data,
  payObligation: async (id: string, body: object = {}) => (await apiClient.post<{ voucherNumber: string | null }>(`/finance/contract-obligations/${id}/pay`, body)).data,
  files: async (kind: 'contracts' | 'suppliers' | 'expenses' | 'custody', id: string) => (await apiClient.get<FileMeta[]>(`/finance/${kind}/${id}/files`)).data,
  upload: async (kind: 'contracts' | 'suppliers' | 'expenses' | 'custody', id: string, file: File) => { const fd = new FormData(); fd.append('file', file); return (await apiClient.post(`/finance/${kind}/${id}/files`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })).data; },
  deleteFile: async (id: string) => (await apiClient.delete(`/finance/files/${id}`)).data,
  downloadFile: async (f: FileMeta) => {
    const r = await apiClient.get<Blob>(`/finance/files/${f.id}`, { responseType: 'blob' });
    const url = URL.createObjectURL(r.data); const a = document.createElement('a'); a.href = url; a.download = f.fileName; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
};

export type ExpenseStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'PAID' | 'CANCELLED';
export interface ExpenseRow { id: string; number: string; type: string; typeLabel: string; category: string; unitId: string | null; unitName?: string; partyId: string | null; beneficiaryName: string; amount: number; paidAmount: number; remaining: number; expenseDate: string; dueDate: string | null; invoiceNo: string | null; description: string; status: ExpenseStatus; requestedByName: string | null; decidedByName: string | null; decisionNote: string | null; overdue: boolean }
export interface ExpenseDetail extends ExpenseRow { payments: Array<{ id: string; voucherNumber: string; amount: number; paidByName: string | null; paidAt: string }> }
export interface ExpenseOptions { types: Array<{ value: string; label: string }>; units: Array<{ id: string; name: string }>; categories: string[]; parties: Array<{ id: string; name: string; kind: string }>; cashboxes: Array<{ id: string; name: string }> }
export interface ExpenseGroup { name: string; count: number; amount: number; paid: number; due: number }
export interface ExpenseReport { totals: { count: number; amount: number; paid: number; due: number; pendingApproval: number; overdueCount: number; overdueAmount: number }; byType: ExpenseGroup[]; byUnit: ExpenseGroup[]; byCategory: ExpenseGroup[]; byBeneficiary: ExpenseGroup[]; byMonth: ExpenseGroup[]; reconciliation: { expensesPaid: number; allPaymentVouchers: number; note: string } }
export const expenseApi = {
  options: async () => (await apiClient.get<ExpenseOptions>('/finance/expenses/options')).data,
  list: async (params: object) => (await apiClient.get<{ total: number; rows: ExpenseRow[] }>('/finance/expenses', { params })).data,
  get: async (id: string) => (await apiClient.get<ExpenseDetail>(`/finance/expenses/${id}`)).data,
  create: async (body: object) => (await apiClient.post<ExpenseRow>('/finance/expenses', body)).data,
  approve: async (id: string) => (await apiClient.post(`/finance/expenses/${id}/approve`)).data,
  reject: async (id: string, note: string) => (await apiClient.post(`/finance/expenses/${id}/reject`, { note })).data,
  cancel: async (id: string, note: string) => (await apiClient.post(`/finance/expenses/${id}/cancel`, { note })).data,
  pay: async (id: string, body: object) => (await apiClient.post<{ voucherNumber: string; status: string; remaining: number }>(`/finance/expenses/${id}/pay`, body)).data,
  report: async (params: object) => (await apiClient.get<ExpenseReport>('/finance/expenses/report', { params })).data,
};

export interface CustodyRow { id: string; number: string; kind: string; kindLabel: string; partyId: string; partyName: string; purpose: string; amount: number; issuedAt: string; dueDate: string; status: 'OPEN' | 'SETTLED' | 'CANCELLED'; issueVoucherNumber: string | null; spent: number; returned: number; shortage: number; overspend: number; settledByName: string | null; settleNote: string | null; due: { state: 'OVERDUE' | 'SOON' | 'OK' | 'CLOSED'; daysLeft: number } }
export interface CustodyOptions { kinds: Array<{ value: string; label: string }>; parties: Array<{ id: string; name: string; kind: string }>; cashboxes: Array<{ id: string; name: string }> }
export const custodyApi = {
  options: async () => (await apiClient.get<CustodyOptions>('/finance/custody/options')).data,
  list: async (params: object) => (await apiClient.get<{ rows: CustodyRow[]; totals: { openCount: number; openAmount: number; overdueCount: number; overdueAmount: number } }>('/finance/custody', { params })).data,
  get: async (id: string) => (await apiClient.get<CustodyRow>(`/finance/custody/${id}`)).data,
  issue: async (body: object) => (await apiClient.post<CustodyRow>('/finance/custody', body)).data,
  settle: async (id: string, body: object) => (await apiClient.post<{ ok: boolean; notes: string[] }>(`/finance/custody/${id}/settle`, body)).data,
  cancel: async (id: string, note: string) => (await apiClient.post(`/finance/custody/${id}/cancel`, { note })).data,
};

export interface FinanceDashboard {
  kpis: { due: number; totalIn: number; totalOut: number; pending: number };
  cashbox: { opening: number; inflow: number; outflow: number; current: number };
  months: Array<{ month: string; inflow: number; outflow: number }>; monthsTotalIn: number; collectionPct: number;
  byCollege: Array<{ id: string; name: string; amount: number }>;
  latest: Array<{ id: string; number: string; date: string; type: string; kind: string; statement: string; party: string; amount: number; status: string }>;
  urgent: Array<{ key: string; label: string; count: number; tab: number }>;
}
export const financeDashboardApi = { overview: async () => (await apiClient.get<FinanceDashboard>('/finance/dashboard')).data };
