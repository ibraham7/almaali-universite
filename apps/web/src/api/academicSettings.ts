import { apiClient } from './client';

export type AcademicScope = 'UNIVERSITY' | 'COLLEGE' | 'PROGRAM';
export type AcademicValue = number | boolean;

export interface AcademicSettingDef {
  key: string; group: string; type: 'int' | 'decimal' | 'boolean'; label: string; description: string; unit?: string; min?: number; max?: number;
}
export interface AcademicSettingVersion { value: AcademicValue; scope: AcademicScope; scopeId: string | null; effectiveFrom: string; reason: string }
export interface AcademicSettingsView {
  groups: Array<{ id: string; label: string; description: string }>;
  definitions: AcademicSettingDef[];
  items: Array<{ key: string; current: AcademicSettingVersion | null; upcoming: AcademicSettingVersion | null }>;
}
export interface AcademicSettingHistoryRow extends AcademicSettingVersion {
  id: string; scopeName: string | null; createdAt: string; createdBy: string | null; state: 'UPCOMING' | 'ACTIVE_OR_PAST';
}

export async function getAcademicSettings(params: { collegeId?: string; programId?: string; date?: string }) {
  return (await apiClient.get<AcademicSettingsView>('/academic-settings', { params })).data;
}
export async function getAcademicSettingHistory(key: string) {
  return (await apiClient.get<AcademicSettingHistoryRow[]>(`/academic-settings/${key}/history`)).data;
}
export async function setAcademicSetting(body: { key: string; scope: AcademicScope; scopeId?: string; value: AcademicValue; effectiveFrom: string; reason: string }) {
  return (await apiClient.post<{ id: string }>('/academic-settings', body)).data;
}
