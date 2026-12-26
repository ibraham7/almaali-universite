import { apiClient } from './client';

export interface AuditLogEntry {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  userId: string | null;
  userName?: string | null;
  details: string | null;
  createdAt: string;
}

export interface AuditLogPage {
  items: AuditLogEntry[];
  hasMore: boolean;
  page: number;
}

export interface AuditLogFilters { q?: string; action?: string; user?: string; from?: string; to?: string; module?: string }

export async function getAuditLogs(page: number, filters: AuditLogFilters = {}) {
  const response = await apiClient.get<AuditLogPage>(
    '/audit-logs',
    { params: { page, ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) } },
  );

  return response.data;
}

// حتى 5000 سطر بنفس التصفية، ليُحفظ ملفاً.
export async function exportAuditLogs(filters: AuditLogFilters) {
  return (await apiClient.get<AuditLogPage>('/audit-logs/export', { params: Object.fromEntries(Object.entries(filters).filter(([, value]) => value)) })).data;
}

export async function getAuditLogActions() {
  const response = await apiClient.get<string[]>('/audit-logs/actions');
  return response.data;
}

export async function getAuditLogsForEntity(
  entity: string,
  entityId: string,
) {
  const response = await apiClient.get<AuditLogEntry[]>(
    `/audit-logs/${entity}/${entityId}`,
  );

  return response.data;
}
