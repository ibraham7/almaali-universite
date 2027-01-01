import { apiClient } from './client';

export type AcademicScope = 'UNIVERSITY' | 'COLLEGE_TYPE' | 'COLLEGE' | 'PROGRAM';
export type AcademicTerm = 'ALL' | 'FIRST' | 'SECOND' | 'SUMMER';
export type AcademicValue = number | boolean;

export interface AcademicSettingDef {
  key: string; group: string; type: 'int' | 'decimal' | 'boolean'; label: string; description: string; unit?: string; termAware?: boolean; terms?: AcademicTerm[]; termType?: 'MANDATORY' | 'OPTIONAL'; min?: number; max?: number;
  // المعمول به قبل اعتماد قيمة، وعدد سنوات الخطة التي يسري عليها إن كان محدوداً.
  whenUnset?: boolean | number;
  whenUnsetYears?: number;
}
export interface AcademicSettingVersion { value: AcademicValue; scope: AcademicScope; scopeId: string | null; term: AcademicTerm; effectiveFrom: string; reason: string }
export interface AcademicSettingsView {
  groups: Array<{ id: string; label: string; description: string }>;
  definitions: AcademicSettingDef[];
  items: Array<{ key: string; current: AcademicSettingVersion | null; upcoming: AcademicSettingVersion | null; pending: number }>;
}
export interface AcademicSettingHistoryRow extends AcademicSettingVersion {
  id: string; scopeName: string | null; createdAt: string; createdBy: string | null; state: 'UPCOMING' | 'ACTIVE_OR_PAST';
}

export async function getAcademicSettings(params: { collegeId?: string; collegeType?: string; programId?: string; date?: string; term?: AcademicTerm }) {
  return (await apiClient.get<AcademicSettingsView>('/academic-settings', { params })).data;
}
export async function getAcademicSettingHistory(key: string) {
  return (await apiClient.get<AcademicSettingHistoryRow[]>(`/academic-settings/${key}/history`)).data;
}
export async function setAcademicSetting(body: { key: string; scope: AcademicScope; scopeId?: string; term?: AcademicTerm; value: AcademicValue; effectiveFrom: string; reason: string }) {
  return (await apiClient.post<{ id: string }>('/academic-settings', body)).data;
}

export type ProposalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export interface AcademicProposal {
  id: string; key: string; value: AcademicValue; scope: AcademicScope; scopeId: string | null; scopeName: string | null; term: AcademicTerm; effectiveFrom: string; reason: string;
  status: ProposalStatus; createdAt: string; proposedBy: string | null; decidedBy: string | null; decidedAt: string | null; decisionNote: string | null; approverRole: string; canDecide: boolean; canRefer: boolean;
  referral: { toRole: string | null; toUserId: string | null; toUser: string | null; by: string | null; at: string; note: string | null } | null;
}
export async function getAcademicProposals(status?: ProposalStatus) {
  return (await apiClient.get<AcademicProposal[]>('/academic-settings/proposals', { params: { status } })).data;
}
export async function decideAcademicProposal(id: string, approve: boolean, note?: string) {
  return (await apiClient.post<{ status: ProposalStatus }>(`/academic-settings/proposals/${id}/${approve ? 'approve' : 'reject'}`, { note })).data;
}
export async function getApprovalRules() {
  return (await apiClient.get<Record<string, string>>('/academic-settings/approval-rules')).data;
}
export async function setApprovalRule(groupId: string, approverRole: string) {
  return (await apiClient.put<{ groupId: string; approverRole: string }>(`/academic-settings/approval-rules/${groupId}`, { approverRole })).data;
}

export interface ReferralTarget { id: string; name: string; role: string }
export async function getReferralTargets() {
  return (await apiClient.get<ReferralTarget[]>('/academic-settings/referral-targets')).data;
}
export async function referAcademicProposal(id: string, body: { toRole?: string; toUserId?: string; note: string }) {
  return (await apiClient.post<{ status: 'REFERRED'; toRole: string; toUserId: string | null }>(`/academic-settings/proposals/${id}/refer`, body)).data;
}
