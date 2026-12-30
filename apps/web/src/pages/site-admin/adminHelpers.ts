import { tr } from './i18n';
import { joinList } from '../../i18n';
import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { getSiteMedia, type SiteMediaRow } from '../../api/siteAdmin';

export function errorText(error: unknown, fallback = tr('theOperationCouldNotBeCompleted')) {
  if (axios.isAxiosError(error)) {
    const message: unknown = error.response?.data?.message;
    if (Array.isArray(message)) return joinList(message);
    if (typeof message === 'string') return message;
  }
  return fallback;
}

export function useMediaList() {
  const [media, setMedia] = useState<SiteMediaRow[]>([]);
  const reload = useCallback(() => getSiteMedia().then(setMedia).catch(() => undefined), []);
  useEffect(() => { void reload(); }, [reload]);
  return { media, images: media.filter((item) => item.mimeType.startsWith('image/')), reload };
}

