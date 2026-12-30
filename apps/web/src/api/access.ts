import { joinList, tc } from '../i18n';
import { apiClient } from './client';

// حوكمة الصلاحيات: السجل المركزي، الأدوار الوظيفية، الإسناد، المنح/السحب، التفويض، التعارض، والتدقيق.
export type ScopeType = 'UNIVERSITY' | 'COLLEGE' | 'DEPARTMENT' | 'PROGRAM';
export const SCOPE_LABELS: Record<ScopeType, string> = { UNIVERSITY: tc('university'), COLLEGE: tc('college'), DEPARTMENT: tc('department'), PROGRAM: tc('program') };

export interface AccessOverview { roles: number; permissions: number; users: number; delegations: number; conflicts: number }
export interface PermissionRow { id: string; key: string; nameAr: string; description: string; module: string; moduleLabel: string; page: string; action: string; sensitive: boolean; enforced: boolean; rolesCount: number }
export interface RoleRow { id: string; code: string; nameAr: string; description: string | null; isActive: boolean; isSystem: boolean; permissionsCount: number; usersCount: number }
export interface RoleDetails { id: string; code: string; nameAr: string; description: string | null; isActive: boolean; isSystem: boolean; locked: boolean; permissionKeys: string[]; users: Array<{ id: string; username: string | null; displayName: string | null; via: string; scopeLabel: string; assignmentId: string | null }> }
export interface RolePreview { added: Array<{ key: string; nameAr: string; sensitive: boolean }>; removed: Array<{ key: string; nameAr: string; sensitive: boolean }>; affectedCount: number; affectedUsers: Array<{ id: string; username: string | null; displayName: string | null }> }
export interface UserHit { id: string; username: string | null; displayName: string | null; email: string; roleName: string }
export interface DelegationRow { id: string; kind: 'PERMISSION' | 'ROLE'; what: string; fromName: string; toName: string; toUserId: string; scopeLabel: string; startsAt: string; endsAt: string; reason: string | null; state: 'ACTIVE' | 'PENDING' | 'ENDED' | 'REVOKED' }
export interface AuditRow { id: string; action: string; createdAt: string; actor: string; target: string | null; details: string | null }
export interface ConflictsView { roleConflicts: Array<{ id: string; label: string; roleName: string; usersCount: number }>; userConflicts: Array<{ id: string; label: string; userId: string; userName: string }>; total: number }
export interface EffectivePermission { key: string; nameAr: string; description: string; moduleLabel: string; sensitive: boolean; enforced: boolean; sources: Array<{ type: 'BASE' | 'ROLE' | 'DELEGATION' | 'GRANT'; label: string; scopeLabel: string; until: string | null }>; denied: { reason: string | null } | null }
export interface UserProfile {
  user: { id: string; username: string | null; email: string; displayName: string | null; status: string; legacyRole: string; roleName: string; lastLoginAt: string | null };
  assignments: Array<{ id: string; roleId: string; roleName: string; roleActive: boolean; scopeLabel: string; startsAt: string; endsAt: string | null; active: boolean }>;
  overrides: Array<{ id: string; effect: 'GRANT' | 'DENY'; permissionKey: string; permissionName: string; scopeLabel: string; reason: string | null; expiresAt: string | null }>;
  delegationsReceived: Array<{ id: string; what: string | null; other: string | null; scopeLabel: string; startsAt: string; endsAt: string; state: string }>;
  delegationsGiven: Array<{ id: string; what: string | null; other: string | null; scopeLabel: string; startsAt: string; endsAt: string; state: string }>;
  isTeacher?: boolean; // يأتي مع «صلاحياتي» فقط
  effective: EffectivePermission[]; effectiveCount: number; deniedCount: number;
  conflicts: Array<{ id: string; label: string }>;
  audit: Array<{ id: string; action: string; createdAt: string; actor: string; details: string | null }>;
}
export type ScopeOptions = Record<'COLLEGE' | 'DEPARTMENT' | 'PROGRAM', Array<{ id: string; nameAr: string }>>;

const get = async <T,>(url: string, params?: Record<string, unknown>) => (await apiClient.get<T>(url, { params })).data;

export const accessApi = {
  overview: () => get<AccessOverview>('/access/overview'),
  modules: () => get<Array<{ key: string; label: string }>>('/access/modules'),
  permissions: (params: { module?: string; action?: string; sensitive?: string; q?: string } = {}) => get<PermissionRow[]>('/access/permissions', params),
  roles: (params: { q?: string; status?: string } = {}) => get<RoleRow[]>('/access/roles', params),
  role: (id: string) => get<RoleDetails>(`/access/roles/${id}`),
  createRole: async (body: { code: string; nameAr: string; description?: string; permissionKeys: string[] }) => (await apiClient.post<{ id: string }>('/access/roles', body)).data,
  updateRole: async (id: string, body: { nameAr?: string; description?: string; isActive?: boolean }) => (await apiClient.patch(`/access/roles/${id}`, body)).data,
  previewPermissions: async (id: string, permissionKeys: string[]) => (await apiClient.post<RolePreview>(`/access/roles/${id}/permissions/preview`, { permissionKeys })).data,
  setPermissions: async (id: string, permissionKeys: string[]) => (await apiClient.put(`/access/roles/${id}/permissions`, { permissionKeys })).data,
  assign: async (body: { userId: string; jobRoleId: string; scopeType: ScopeType; scopeId?: string; endsAt?: string }) => (await apiClient.post('/access/assignments', body)).data,
  unassign: async (id: string) => (await apiClient.delete(`/access/assignments/${id}`)).data,
  addOverride: async (body: { userId: string; permissionKey: string; effect: 'GRANT' | 'DENY'; scopeType?: ScopeType; scopeId?: string; reason: string; expiresAt?: string }) => (await apiClient.post('/access/overrides', body)).data,
  removeOverride: async (id: string) => (await apiClient.delete(`/access/overrides/${id}`)).data,
  delegations: (status?: string) => get<DelegationRow[]>('/access/delegations', { status }),
  delegate: async (body: Record<string, string | undefined>) => (await apiClient.post('/access/delegations', body)).data,
  revokeDelegation: async (id: string) => (await apiClient.delete(`/access/delegations/${id}`)).data,
  users: (q?: string) => get<UserHit[]>('/access/users', { q }),
  me: () => get<UserProfile>('/access/me'),
  profile: (id: string) => get<UserProfile>(`/access/users/${id}`),
  scopes: () => get<ScopeOptions>('/access/scopes'),
  conflicts: () => get<ConflictsView>('/access/conflicts'),
  audit: (take = 50) => get<AuditRow[]>('/access/audit', { take }),
  auditSearch: (params: { page: number; pageSize: number; action?: string; q?: string; from?: string; to?: string }) => get<{ total: number; page: number; pageSize: number; rows: AuditRow[] }>('/access/audit/search', params),
};

export const ACCESS_ACTION_LABELS: Record<string, { label: string; tone: 'green' | 'blue' | 'gold' | 'navy' | 'red' }> = {
  ACCESS_ROLE_CREATED: { label: tc('roleCreated'), tone: 'green' },
  ACCESS_ROLE_UPDATED: { label: tc('roleEdited'), tone: 'blue' },
  ACCESS_ROLE_ENABLED: { label: tc('roleActivated'), tone: 'green' },
  ACCESS_ROLE_DISABLED: { label: tc('roleDeactivated'), tone: 'navy' },
  ACCESS_ROLE_PERMISSIONS_CHANGED: { label: tc('rolePermissionsEdited'), tone: 'blue' },
  ACCESS_ROLE_ASSIGNED: { label: tc('roleAssigned'), tone: 'green' },
  ACCESS_ROLE_UNASSIGNED: { label: tc('assignmentWithdrawn'), tone: 'navy' },
  ACCESS_PERMISSION_GRANTED: { label: tc('permissionGranted'), tone: 'green' },
  ACCESS_PERMISSION_DENIED: { label: tc('permissionWithdrawn'), tone: 'red' },
  ACCESS_OVERRIDE_REMOVED: { label: tc('grantOrWithdrawalCancelled'), tone: 'navy' },
  ACCESS_DELEGATION_CREATED: { label: tc('delegation'), tone: 'gold' },
  ACCESS_DELEGATION_REVOKED: { label: tc('delegationCancelled'), tone: 'navy' },
};

export function accessError(error: unknown) {
  const data = (error as { response?: { data?: { message?: string | string[] } } })?.response?.data;
  if (Array.isArray(data?.message)) return joinList(data.message);
  return data?.message ?? tc('anUnexpectedErrorOccurred');
}
