import { locale } from '../../i18n';

export const fmtDate = (value: string | null | undefined) => (value ? new Date(value).toLocaleDateString(locale('ar')) : '—');
export const fmtDateTime = (value: string) => new Date(value).toLocaleString(locale('ar'));
export const userName = (u: { displayName?: string | null; username?: string | null } | null | undefined) => u?.displayName ?? u?.username ?? '—';
