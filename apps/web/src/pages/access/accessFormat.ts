export const fmtDate = (value: string | null | undefined) => (value ? new Date(value).toLocaleDateString('ar') : '—');
export const fmtDateTime = (value: string) => new Date(value).toLocaleString('ar');
export const userName = (u: { displayName?: string | null; username?: string | null } | null | undefined) => u?.displayName ?? u?.username ?? '—';
