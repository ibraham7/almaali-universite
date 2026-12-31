import { apiClient } from './client';

export type EnrollmentStatusCode = 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'CONFIRMED' | 'DROPPED' | 'CANCELLED';

export interface RegistrationMonitorRow {
  id: string; status: EnrollmentStatusCode; updatedAt: string; universityId: string; studentName: string; semester: string; activeItems: number; droppedItems: number; belowMinReason: string | null;
}
export interface RegistrationMonitor { byStatus: Partial<Record<EnrollmentStatusCode, number>>; droppedItems: number; rows: RegistrationMonitorRow[] }

export async function getRegistrationMonitor(params: { status?: string } = {}) {
  return (await apiClient.get<RegistrationMonitor>('/student-enrollments/monitor', { params })).data;
}
