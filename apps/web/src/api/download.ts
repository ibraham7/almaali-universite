import { apiClient } from './client';

// تنزيل ملف محميّ بجلسة الدخول.
export async function download(url: string, name: string) {
  const r = await apiClient.get<Blob>(url, { responseType: 'blob' }); const link = URL.createObjectURL(r.data); const a = document.createElement('a'); a.href = link; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(link), 10_000);
}
