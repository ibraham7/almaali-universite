import axios from 'axios';

export function mfaErrorText(error: unknown, fallback = 'تعذر تنفيذ العملية.') {
  if (axios.isAxiosError(error)) {
    const message: unknown = error.response?.data?.message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return message.join('، ');
    if (error.response?.status === 429) return 'محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة.';
    if (!error.response) return 'تعذر الاتصال بالخادم.';
  }
  return fallback;
}

