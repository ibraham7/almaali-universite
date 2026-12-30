import { tr } from './i18n';
import { useEffect, useState } from 'react';
import { apiClient } from '../../api/client';
import { accessApi } from '../../api/access';

export interface Topic { id: string; title: string; body: string; videoUrl: string | null; mediaIds: string[] }
export interface ReadGuide { id: string; panelKey: string; panelLabel: string; category: string | null; version: number; publishedAt: string | null; title: string; summary: string; topics: Topic[] }
export interface MyRequest { id: string; text: string; status: RequestStatus; reply: string | null; createdAt: string; handledAt: string | null; guide: { title: string } | null }

export type GuideStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type RequestStatus = 'NEW' | 'IN_PROGRESS' | 'DONE' | 'REJECTED';
export type PanelState = 'DONE' | 'PROGRESS' | 'NONE';
type Tint = 'default' | 'success' | 'warning' | 'error' | 'info';
export const GUIDE_STATUS: Record<GuideStatus, [string, Tint]> = { DRAFT: [tr('draft'), 'warning'], PUBLISHED: [tr('published'), 'success'], ARCHIVED: [tr('archived'), 'default'] };
export const REQUEST_STATUS: Record<RequestStatus, [string, Tint]> = { NEW: [tr('new'), 'warning'], IN_PROGRESS: [tr('inProgress'), 'info'], DONE: [tr('done'), 'success'], REJECTED: [tr('notDone'), 'default'] };
export const PANEL_STATE: Record<PanelState, string> = { DONE: tr('documented'), PROGRESS: tr('beingDocumented'), NONE: tr('notDocumented') };

export interface PanelRow { key: string; label: string; category: string; excluded: boolean; addedAt: string | null; guides: number; newPages: string[]; state: PanelState; percent: number; topics: number }
export interface Overview {
  panels: PanelRow[]; documented: number; progress: number; none: number; total: number; percent: number; guides: number; topics: number; drafts: number; openRequests: number; newRequests: number;
  updates: Array<{ id: string; action: string; details: string | null; createdAt: string }>;
}
export interface GuideRow {
  id: string; title: string; summary: string; panelKey: string; panelLabel: string; categoryId: string | null; category: { nameAr: string } | null; audience: string[]; status: GuideStatus; version: number; hasChanges: boolean;
  publishedAt: string | null; updatedAt: string; updatedByName: string | null; topics: Array<{ id: string; title: string; videoUrl: string | null; mediaIds: string[]; updatedAt: string }>;
}
export interface GuideFull extends Omit<GuideRow, 'topics' | 'category'> { topics: Topic[]; versions: Array<{ id: string; version: number; note: string; publishedByName: string | null; createdAt: string }> }
export interface Options { panels: Array<{ key: string; label: string; guideTitle: string }>; categories: Array<{ id: string; nameAr: string; sortOrder: number }>; roles: Array<{ code: string; nameAr: string }> }
export interface MediaRow { id: string; fileName: string; sizeBytes: number; uploadedByName: string | null; createdAt: string; usedIn: string[] }
export interface VersionRow { id: string; version: number; note: string; publishedByName: string | null; createdAt: string; guideId: string; guideTitle: string; current: boolean }
export interface RequestRow { id: string; panelLabel: string; guideId: string | null; guideTitle: string | null; text: string; status: RequestStatus; reply: string | null; createdByName: string | null; handledByName: string | null; handledAt: string | null; createdAt: string }

const pad = (n: number) => String(n).padStart(2, '0');
export const when = (v: string | null) => { if (!v) return '—'; const d = new Date(v); return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export const youtubeId = (url: string | null) => (url ? /(?:youtu\.be\/|[?&]v=|embed\/|shorts\/)([\w-]{11})/.exec(url)?.[1] ?? null : null);
// بحث عربي متسامح: يتجاهل التشكيل وفروق الهمزات والتاء المربوطة.
// i18n-data
export const plain = (s: string) => s.replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase().trim();
export const matches = (q: string, ...parts: Array<string | null>) => { const hay = plain(parts.filter(Boolean).join(' ')); return plain(q).split(/\s+/).every((w) => hay.includes(w)); };

export const HELP_PERMS = { edit: 'help.guides.update', publish: 'help.publishing.approve', requests: 'help.requests.manage' };
let cache: { token: string | null; promise: Promise<Set<string>> } | null = null;
// صلاحيات المستخدم الفعلية للرئيسية ومركز التوثيق (مرة واحدة لكل جلسة). null = قيد التحميل.
export function useHelpPerms(enabled = true): Set<string> | null {
  const [keys, setKeys] = useState<Set<string> | null>(null);
  useEffect(() => {
    if (!enabled) return; let alive = true; const token = localStorage.getItem('access_token');
    if (!cache || cache.token !== token) cache = { token, promise: accessApi.me().then((p) => new Set(p.effective.filter((e) => !e.denied).map((e) => e.key))).catch(() => new Set<string>()) };
    void cache.promise.then((k) => { if (alive) setKeys(k); }); return () => { alive = false; };
  }, [enabled]);
  return keys;
}

export async function uploadImage(file: File) { const form = new FormData(); form.append('file', file); return (await apiClient.post<{ id: string; fileName: string }>('/help-center/media', form, { headers: { 'Content-Type': 'multipart/form-data' } })).data; }
export interface GuideDraft { id?: string; title: string; summary: string; panelKey: string; categoryId: string; audience: string[] }
