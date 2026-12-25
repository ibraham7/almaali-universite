import {
    apiClient,
} from './client';

export type UserStatus =
    | 'PENDING_VERIFICATION'
    | 'ACTIVE'
    | 'SUSPENDED'
    | 'LOCKED'
    | 'DISABLED';

export type RoleCode =
    | 'SUPER_ADMIN'
    | 'SYSTEM_SUPERVISOR'
    | 'EMPLOYEE'
    | 'STUDENT'
    | 'ADVISOR'
    | 'REGISTRAR'
    | 'SYSTEM_ADMIN'
    | 'SITE_EDITOR'
    | 'AFFAIRS_STAFF'
    | 'ACADEMIC_AFFAIRS'
    | 'FINANCE_STAFF'
    | 'HR_STAFF'
    | 'LIBRARY_STAFF'
    | 'QUALITY_OFFICE'
    | 'SECRETARIAT'
    | 'FACULTY_STAFF';

// أنواع الحسابات الأساسية للموظفين والإدارة (الطالب يُنشأ من مسار الطلاب).
export type StaffAccountType = 'SUPER_ADMIN' | 'SYSTEM_ADMIN' | 'SYSTEM_SUPERVISOR' | 'EMPLOYEE' | 'FACULTY_STAFF';
export const STAFF_ACCOUNT_TYPES: StaffAccountType[] = ['SUPER_ADMIN', 'SYSTEM_ADMIN', 'SYSTEM_SUPERVISOR', 'EMPLOYEE', 'FACULTY_STAFF'];
export const ACCOUNT_TYPES: RoleCode[] = ['SUPER_ADMIN', 'SYSTEM_ADMIN', 'SYSTEM_SUPERVISOR', 'EMPLOYEE', 'STUDENT', 'FACULTY_STAFF'];

export interface Role {
    id: string;

    code: RoleCode;

    name: string;

    description?: string | null;

    isActive: boolean;
}

export interface UserStudent {
    id: string;

    universityId: string;

    firstName: string;

    middleName?: string | null;

    familyName: string;

    universityEmail?: string | null;
}

export interface SystemUser {
    id: string;

    email: string;
    username?: string | null;
    displayName?: string | null;

    status: UserStatus;

    roleId: string;

    role: Role;

    student?: UserStudent | null;

    createdAt: string;

    updatedAt: string;

    lastLoginAt?: string | null;
    hasAvatar?: boolean;
    // الأدوار الوظيفية السارية المسندة للحساب (مسجّل، مرشد أكاديمي...).
    jobRoles?: Array<{ nameAr: string; legacyRole: string | null }>;
}

export async function createStaffUser(data: {
    displayName: string;
    username: string;
    password: string;
    roleCode: StaffAccountType;
}) {
    const response = await apiClient.post<SystemUser>('/users', data);
    return response.data;
}

export async function getUsers(
    params?: {
        search?: string;

        status?: string;

        role?: string;
    },
) {
    const response =
        await apiClient.get<
            SystemUser[]
        >('/users', {
            params,
        });

    return response.data;
}

export async function getRoles() {
    const response =
        await apiClient.get<
            Role[]
        >('/users/roles');

    return response.data;
}

export async function getSignupAttempts() {
    const response = await apiClient.get<{ failedCount: number; attempts: Array<{ id: string; succeeded: boolean; createdAt: string }> }>('/users/signup-attempts');
    return response.data;
}

export async function resetStudentSignup(id: string) {
    const response = await apiClient.post<{ reset: boolean }>(`/users/${id}/reset-signup`);
    return response.data;
}

export async function getUser(
    id: string,
) {
    const response =
        await apiClient.get<SystemUser>(
            `/users/${id}`,
        );

    return response.data;
}

export async function updateUserStatus(
    id: string,
    status: UserStatus,
) {
    const response =
        await apiClient.patch<SystemUser>(
            `/users/${id}/status`,
            {
                status,
            },
        );

    return response.data;
}

export const updateUserName = async (id: string, displayName: string) => (await apiClient.patch<{ id: string; displayName: string }>(`/users/${id}/name`, { displayName })).data;

export async function updateUserRole(
    id: string,
    roleCode: RoleCode,
) {
    const response =
        await apiClient.patch<SystemUser>(
            `/users/${id}/role`,
            {
                roleCode,
            },
        );

    return response.data;
}

// حذف الحسابات غير المرتبطة: blockers فارغة = يمكن حذفه.
export interface DeletionCheck { id: string; name: string; blockers: string[] }
export const checkUsersDeletion = async (ids: string[]) => (await apiClient.post<DeletionCheck[]>('/users/deletion-check', { ids })).data;
export const deleteUnlinkedUsers = async (ids: string[]) => (await apiClient.post<{ deleted: string[]; skipped: DeletionCheck[] }>('/users/delete', { ids })).data;
