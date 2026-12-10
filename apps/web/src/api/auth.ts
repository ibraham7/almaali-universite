import { apiClient } from './client';

import type {
  LoginRequest,
  LoginResponse,
  SessionResponse,
} from '../types/auth';

// «تذكّر هذا الجهاز»: رمز موقّع من الخادم (30 يوماً) يتخطى خطوة الرمز على هذا المتصفح فقط.
const DEVICE_KEY = 'mfa_device_token';
export function getDeviceToken(): string | undefined {
  try { return localStorage.getItem(DEVICE_KEY) ?? undefined; } catch { return undefined; }
}
export function saveDeviceToken(token?: string) {
  if (!token) return;
  try { localStorage.setItem(DEVICE_KEY, token); } catch { /* التخزين غير متاح: يُطلب الرمز في كل دخول */ }
}

export async function loginRequest(
  data: LoginRequest,
): Promise<LoginResponse> {
  const response = await apiClient.post<LoginResponse>(
    '/auth/login',
    { ...data, device_token: getDeviceToken() },
  );

  return response.data;
}

export async function studentSignupRequest(data: {
  universityId: string;
  fullName: string;
  fatherName: string;
  motherName: string;
  nationalId?: string;
  applicationNumber: string;
  birthPlace?: string;
  dateOfBirth?: string;
}) {
  const response = await apiClient.post<{ verificationToken: string }>(
    '/auth/student-signup', data,
  );
  return response.data;
}

export async function completeStudentSignupRequest(data: { verificationToken: string; password: string }) {
  const response = await apiClient.post<{ message: string }>('/auth/student-signup/complete', data);
  return response.data;
}

// ----- المصادقة الثنائية -----
export interface MfaEnrollment { secret: string; otpauthUrl: string }
export interface MfaStatus { enabled: boolean; required: boolean; recoveryLeft: number }

export async function mfaVerifyRequest(token: string, code: string, remember = false) {
  const data = (await apiClient.post<SessionResponse & { device_token?: string }>('/auth/mfa/verify', { mfa_token: token, code, remember_device: remember })).data;
  saveDeviceToken(data.device_token);
  return data;
}
export async function mfaSetupRequest(token: string) {
  return (await apiClient.post<MfaEnrollment>('/auth/mfa/setup', { mfa_token: token })).data;
}
export async function mfaEnableRequest(token: string, code: string, remember = false) {
  const data = (await apiClient.post<SessionResponse & { recoveryCodes: string[]; device_token?: string }>('/auth/mfa/enable', { mfa_token: token, code, remember_device: remember })).data;
  saveDeviceToken(data.device_token);
  return data;
}
export async function getMfaStatus() { return (await apiClient.get<MfaStatus>('/auth/mfa/status')).data; }
export async function mfaBegin() { return (await apiClient.post<MfaEnrollment>('/auth/mfa/begin', {})).data; }
export async function mfaConfirm(code: string) { return (await apiClient.post<{ recoveryCodes: string[] }>('/auth/mfa/confirm', { code })).data; }
export async function mfaDisable(password: string, code: string) { return (await apiClient.post<{ enabled: boolean }>('/auth/mfa/disable', { password, code })).data; }
export async function mfaRecoveryCodes(password: string, code: string) { return (await apiClient.post<{ recoveryCodes: string[] }>('/auth/mfa/recovery-codes', { password, code })).data; }

export async function forgotPasswordRequest(identifier: string) { return (await apiClient.post<{ message: string }>('/auth/forgot-password', { identifier })).data; }
export async function resetPasswordRequest(token: string, newPassword: string) { return (await apiClient.post<{ message: string }>('/auth/reset-password', { token, newPassword })).data; }
