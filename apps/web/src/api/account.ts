import { tAccount, type Language } from '../i18n';
import { apiClient } from './client';

export interface AccountContact { name: string | null; phone: string | null; recoveryEmail: string | null; hasAvatar: boolean; language?: string }

export const AVATAR_CHANGED = 'almaali:avatar-changed';
const notifyAvatar = () => window.dispatchEvent(new Event(AVATAR_CHANGED));

export const accountApi = {
  me: async () => (await apiClient.get<AccountContact>('/account/me')).data,
  update: async (body: { phone?: string | null; recoveryEmail?: string | null; language?: Language }) => (await apiClient.patch<AccountContact>('/account/me', body)).data,
  setAvatar: async (file: Blob) => {
    const form = new FormData();
    form.append('file', file, 'avatar.jpg');
    const res = (await apiClient.put<{ hasAvatar: boolean }>('/account/me/avatar', form, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
    notifyAvatar();
    return res;
  },
  removeAvatar: async () => { const res = (await apiClient.delete('/account/me/avatar')).data; notifyAvatar(); return res; },
  avatarBlob: async () => (await apiClient.get<Blob>('/account/me/avatar', { responseType: 'blob' })).data,
};

// قص الصورة مربعة من المنتصف وتصغيرها إلى 256px قبل الرفع (الخادم يقبل حتى 512KB).
export async function squareAvatar(file: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error(tAccount('chooseAJpgPngOrWebp'));
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  canvas.getContext('2d')?.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
  if (!blob) throw new Error(tAccount('thePhotoCouldNotBeProcessed'));
  return blob;
}
