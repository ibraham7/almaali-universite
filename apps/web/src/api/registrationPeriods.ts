import { apiClient } from './client';

export interface RegistrationPeriod {
  id: string;
  semesterId: string;
  startDateTime: string;
  endDateTime: string;
  minCredits: number;
  maxCredits: number;
  advisorApprovalRequired: boolean;
  dropAllowed: boolean;
  addDropDeadline?: string | null;
  reason?: string | null;
  // الطلاب المعنيون: الجميع، المستجدون، القدامى
  studentGroup?: 'ALL' | 'NEW' | 'CONTINUING';
  // هل للفصل دفعة مشروطة بالتسجيل حددتها المالية
  paymentRequired?: boolean;
}

export interface RegistrationPeriodInput {
  semesterId: string;
  startDateTime: string;
  endDateTime: string;
  minCredits: number;
  maxCredits: number;
  advisorApprovalRequired: boolean;
  dropAllowed: boolean;
  addDropDeadline?: string | null;
  reason?: string | null;
  // الطلاب المعنيون: الجميع، المستجدون، القدامى
  studentGroup?: 'ALL' | 'NEW' | 'CONTINUING';
}

export async function getRegistrationPeriodsBySemester(
  semesterId: string,
) {
  const { data } = await apiClient.get<RegistrationPeriod[]>(
    `/registration-periods/semester/${semesterId}`,
  );

  return data;
}

export async function createRegistrationPeriod(
  input: RegistrationPeriodInput,
) {
  const { data } = await apiClient.post<RegistrationPeriod>(
    '/registration-periods',
    input,
  );

  return data;
}

export async function updateRegistrationPeriod(
  id: string,
  input: Partial<RegistrationPeriodInput>,
) {
  const { data } = await apiClient.patch<RegistrationPeriod>(
    `/registration-periods/${id}`,
    input,
  );

  return data;
}

// الحد الأدنى المعتمد في الإعدادات الأكاديمية للفصل. null يعني أنه يُكتب في فترة التسجيل.
export async function getSemesterMinCredits(semesterId: string) {
  return (await apiClient.get<{ minCredits: number | null }>(`/registration-periods/semester/${semesterId}/min-credits`)).data.minCredits;
}
