import { apiClient } from './client';

export type AdvisorApprovalStatus =
    | 'PENDING'
    | 'APPROVED'
    | 'REJECTED';

interface AcademicEntity {
    id: string;
    nameAr: string;
    nameEn?: string | null;
}

export interface AdvisorAvailableCourse {
    id: string;
    code: string;
    nameAr: string;
    // سبب منع التسجيل (متطلب سابق غير محقق)، أو null إن كان المقرر متاحاً.
    blockedReason: string | null;
    credits: number;
    academicYear: AcademicEntity & {
        levelNumber: number;
    };
    semester: AcademicEntity & {
        semesterNumber: number;
    };
    sections: Array<{
        id: string;
        sectionNumber: string;
        enrolledCount: number;
        maxCapacity: number;
        teacher?: {
            id: string;
            name: string;
        } | null;
        classroom?: {
            id: string;
            name: string;
        } | null;
        schedules: Array<{
            id: string;
            day: string;
            startTime: string;
            endTime: string;
        }>;
    }>;
}

export interface AdvisorApproval {
    id: string;
    enrollmentId: string;
    advisorId: string;
    status: AdvisorApprovalStatus;
    note?: string | null;
    // ساعات الطالب مقابل الحد الأدنى المعتمد للفصل.
    creditLoad: { registered: number; min: number; below: boolean };
    createdAt: string;
    updatedAt: string;

    enrollment: {
        id: string;
        semesterId: string;
        status: string;
        belowMinReason?: string | null;

        student: {
            id: string;
            universityId: string;
            firstName: string;
            middleName?: string | null;
            familyName: string;
            englishName?: string | null;
            universityEmail?: string | null;
            college?: AcademicEntity | null;
            department?: AcademicEntity | null;
            program?: AcademicEntity | null;
            studyPlan?: AcademicEntity | null;
            academicYear?: (AcademicEntity & {
                levelNumber: number;
            }) | null;
            semester?: (AcademicEntity & {
                semesterNumber: number;
            }) | null;
        };

        items: Array<{
            id: string;
            course: {
                id: string;
                code: string;
                nameAr: string;
                nameEn?: string | null;
                credits: number;
            };
            section: {
                id: string;
                sectionNumber: string;
                teacher?: {
                    id: string;
                    name: string;
                } | null;
                classroom?: {
                    id: string;
                    name: string;
                } | null;
                schedules: Array<{
                    id: string;
                    day: string;
                    startTime: string;
                    endTime: string;
                }>;
            };
        }>;
    };
}

export async function getMyAdvisorApprovals() {
    const { data } = await apiClient.get<AdvisorApproval[]>(
        '/advisor-approvals/me',
    );
    return data;
}

export async function getAdvisorAvailableCourses(
    approvalId: string,
) {
    const { data } = await apiClient.get<AdvisorAvailableCourse[]>(
        `/advisor-approvals/${approvalId}/available-courses`,
    );
    return data;
}

export async function updateAdvisorApproval(
    approvalId: string,
    payload: {
        status: 'APPROVED' | 'REJECTED';
        note?: string;
    },
) {
    const { data } = await apiClient.patch<AdvisorApproval>(
        `/advisor-approvals/${approvalId}`,
        payload,
    );
    return data;
}

export async function advisorAddRegistrationCourse(
    approvalId: string,
    payload: {
        courseId: string;
        sectionId: string;
    },
) {
    const { data } = await apiClient.post<AdvisorApproval>(
        `/advisor-approvals/${approvalId}/courses`,
        payload,
    );
    return data;
}

export async function advisorRemoveRegistrationCourse(
    approvalId: string,
    enrollmentItemId: string,
) {
    const { data } = await apiClient.post<AdvisorApproval>(
        `/advisor-approvals/${approvalId}/courses/remove`,
        { enrollmentItemId },
    );
    return data;
}

export async function advisorCancelRegistration(
    approvalId: string,
    note?: string,
) {
    const { data } = await apiClient.post<AdvisorApproval>(
        `/advisor-approvals/${approvalId}/cancel-registration`,
        { note },
    );
    return data;
}
