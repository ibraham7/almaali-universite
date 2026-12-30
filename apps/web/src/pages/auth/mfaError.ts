import { joinList, tAuth } from '../../i18n';
import axios from 'axios';

export function mfaErrorText(error: unknown, fallback = tAuth('theOperationCouldNotBeCompleted')) {
  if (axios.isAxiosError(error)) {
    const message: unknown = error.response?.data?.message;
    if (typeof message === 'string') return message;
    if (Array.isArray(message)) return joinList(message);
    if (error.response?.status === 429) return tAuth('tooManyAttemptsWaitAMoment');
    if (!error.response) return tAuth('couldNotConnectToTheServer');
  }
  return fallback;
}

