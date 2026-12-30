import { tApi } from '../i18n';
import { apiClient } from './client';

export type SiteStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export const SITE_STATUS_LABEL: Record<SiteStatus, string> = { DRAFT: tApi('draft'), PUBLISHED: tApi('published'), ARCHIVED: tApi('archived') };
export type SiteItemKind = 'STAT' | 'VALUE' | 'GOAL' | 'MILESTONE' | 'ADMISSION_STEP' | 'FAQ' | 'NEWS_CATEGORY' | 'ORG_NODE' | 'QUICK_LINK';
export const SITE_KIND_LABEL: Record<SiteItemKind, string> = {
  STAT: tApi('universityInNumbers'), VALUE: tApi('values'), GOAL: tApi('goals'), MILESTONE: tApi('universityHistoryAndDevelopmentStages'), ADMISSION_STEP: tApi('applicationSteps'), FAQ: tApi('frequentlyAskedQuestions'), NEWS_CATEGORY: tApi('newsCategories'), ORG_NODE: tApi('organizationalStructure'), QUICK_LINK: tApi('quickLinksHomePage'),
};
// ما يعنيه «الحقل الإضافي» لكل نوع
export const SITE_KIND_EXTRA: Partial<Record<SiteItemKind, string>> = { STAT: tApi('valueSuchAs12'), MILESTONE: tApi('year'), GOAL: tApi('iconAnEmojiSuchAs'), QUICK_LINK: tApi('linkNewsOrHttps'), ORG_NODE: tApi('belongsToUnit') };

export interface SettingDef { key: string; group: 'home' | 'about' | 'admission' | 'contact' | 'sections'; label: string; max: number; multiline?: boolean; kind?: 'text' | 'url' | 'media' | 'link' }
export interface SiteItemRow { id: string; kind: SiteItemKind; title: string; text: string; extra: string | null; sortOrder: number; status: SiteStatus }
export interface SiteNewsRow { id: string; type: 'NEWS' | 'ANNOUNCEMENT'; category: string; title: string; summary: string; body: string; coverMediaId: string | null; publishedAt: string | null; status: SiteStatus; createdAt: string }
export interface SiteTestimonialRow { id: string; text: string; name: string; role: string; sortOrder: number; status: SiteStatus }
export interface SiteMediaRow { id: string; fileName: string; mimeType: string; sizeBytes: number; altText: string | null; isArchived: boolean; createdAt: string }
export interface SiteMessageRow { id: string; name: string; contact: string; subject: string; message: string; status: 'NEW' | 'READ' | 'REPLIED' | 'ARCHIVED'; createdAt: string; handledAt: string | null; replyText: string | null; repliedAt: string | null }
export interface ProfileFields { summary: string; details: string; mediaId: string | null; sortOrder: number; isVisible: boolean; saved: boolean }
export interface AcademicNode extends ProfileFields {
  id: string; nameAr: string; departments?: AcademicNode[]; programs?: AcademicNode[];
}

const get = async <T>(url: string, params?: object) => (await apiClient.get<T>(url, { params })).data;
const post = async <T>(url: string, body?: object) => (await apiClient.post<T>(url, body)).data;
const patch = async <T>(url: string, body: object) => (await apiClient.patch<T>(url, body)).data;
const put = async <T>(url: string, body: object) => (await apiClient.put<T>(url, body)).data;

export const getSiteSettings = () => get<{ defs: SettingDef[]; values: Record<string, string> }>('/site-admin/settings');
export const saveSiteSettings = (values: Record<string, string>) => put<{ updated: number }>('/site-admin/settings', { values });

export const getSiteItems = () => get<SiteItemRow[]>('/site-admin/items');
export const createSiteItem = (body: { kind: SiteItemKind; title: string; text?: string; extra?: string; sortOrder?: number }) => post<SiteItemRow>('/site-admin/items', body);
export const updateSiteItem = (id: string, body: { title?: string; text?: string; extra?: string; sortOrder?: number }) => patch<SiteItemRow>(`/site-admin/items/${id}`, body);
export const setSiteItemStatus = (id: string, status: SiteStatus) => post<SiteItemRow>(`/site-admin/items/${id}/status`, { status });

export const getSiteNewsAdmin = () => get<SiteNewsRow[]>('/site-admin/news');
export const createSiteNews = (body: { type: string; category?: string; title: string; summary?: string; body?: string; coverMediaId?: string | null }) => post<SiteNewsRow>('/site-admin/news', body);
export const updateSiteNews = (id: string, body: { type?: string; category?: string; title?: string; summary?: string; body?: string; coverMediaId?: string | null }) => patch<SiteNewsRow>(`/site-admin/news/${id}`, body);
export const setSiteNewsStatus = (id: string, status: SiteStatus) => post<SiteNewsRow>(`/site-admin/news/${id}/status`, { status });

export const getSiteTestimonials = () => get<SiteTestimonialRow[]>('/site-admin/testimonials');
export const createSiteTestimonial = (body: { text: string; name: string; role?: string; sortOrder?: number }) => post<SiteTestimonialRow>('/site-admin/testimonials', body);
export const updateSiteTestimonial = (id: string, body: { text?: string; name?: string; role?: string; sortOrder?: number }) => patch<SiteTestimonialRow>(`/site-admin/testimonials/${id}`, body);
export const setSiteTestimonialStatus = (id: string, status: SiteStatus) => post<SiteTestimonialRow>(`/site-admin/testimonials/${id}/status`, { status });

export const getSiteAcademic = () => get<AcademicNode[]>('/site-admin/academic');
export const saveSiteProfile = (kind: 'COLLEGE' | 'DEPARTMENT' | 'PROGRAM', refId: string, body: { summary?: string; details?: string; mediaId?: string | null; sortOrder?: number; isVisible?: boolean }) => put(`/site-admin/academic/${kind}/${refId}`, body);

export const getSiteMedia = (archived = false) => get<SiteMediaRow[]>('/site-admin/media', archived ? { archived: 1 } : undefined);
const MAX_UPLOAD_BYTES = 3.5 * 1024 * 1024; // أقل من حد الخادم (4MB) بهامش أمان

// صور الكاميرا/الجوال كبيرة: نصغّرها في المتصفح قبل الرفع (أطول ضلع 2400px) مع الحفاظ على الاتجاه والجودة.
export async function shrinkImage(file: File): Promise<File> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size <= MAX_UPLOAD_BYTES) return file;
  const bitmap = await createImageBitmap(file);
  const outType = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
  const ext = outType === 'image/jpeg' ? 'jpg' : 'webp';
  let side = 2400;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.86, 0.75, 0.65]) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, outType, quality));
      if (blob && blob.size <= MAX_UPLOAD_BYTES) { bitmap.close(); return new File([blob], `${file.name.replace(/\.[^.]*$/, '')}.${ext}`, { type: outType }); }
    }
    side = Math.round(side * 0.75);
  }
  bitmap.close();
  throw new Error(tApi('theImageCouldNotBeMade'));
}

export async function uploadSiteMedia(original: File, altText: string) {
  const file = await shrinkImage(original);
  const form = new FormData();
  form.append('file', file);
  if (altText.trim()) form.append('altText', altText.trim());
  return (await apiClient.post<SiteMediaRow>('/site-admin/media', form, { headers: { 'Content-Type': 'multipart/form-data' } })).data;
}
export const updateSiteMedia = (id: string, altText: string) => patch(`/site-admin/media/${id}`, { altText });
export const archiveSiteMedia = (id: string) => post(`/site-admin/media/${id}/archive`);
export const restoreSiteMedia = (id: string) => post(`/site-admin/media/${id}/restore`);

export const getSiteMessages = () => get<SiteMessageRow[]>('/site-admin/messages');
export const replySiteMessage = (id: string, replyText: string) => post(`/site-admin/messages/${id}/reply`, { replyText });
export const setSiteMessageStatus = (id: string, status: 'NEW' | 'READ' | 'ARCHIVED') => post(`/site-admin/messages/${id}/status`, { status });

export type EntryKind = 'EVENT' | 'RESEARCH' | 'GRADUATE_STORY' | 'GRADUATE_NEWS' | 'CAMPUS';
export const ENTRY_KIND_LABEL: Record<EntryKind, string> = { EVENT: tApi('events'), RESEARCH: tApi('scientificResearch'), GRADUATE_STORY: tApi('graduatesSuccessStories'), GRADUATE_NEWS: tApi('graduatesNewsAndEvents'), CAMPUS: tApi('campusLife') };
export const ENTRY_CATEGORIES: Record<EntryKind, string[]> = {
  EVENT: [], GRADUATE_STORY: [], GRADUATE_NEWS: [],
  // i18n-data: تُحفظ في القاعدة كما هي، وتُعرض عبر tTerm.
  RESEARCH: ['أبحاث ودراسات', 'مؤتمرات وندوات علمية', 'مجلات ومنشورات', 'مبادرات ومشاريع بحثية', 'إنجازات الهيئة التدريسية والباحثين'],
  // i18n-data
  CAMPUS: ['أنشطة وفعاليات طلابية', 'مؤتمرات وندوات', 'أنشطة ثقافية واجتماعية ورياضية', 'مرافق وخدمات جامعية', 'صور وتغطيات إعلامية'],
};
export interface SiteEntryRow {
  id: string; kind: EntryKind; category: string; title: string; summary: string; body: string; location: string; startsAt: string | null; endsAt: string | null;
  coverMediaId: string | null; galleryIds: string[]; videos: string[]; sortOrder: number; status: SiteStatus; publishedAt: string | null;
}
export type SiteEntryInput = Partial<Omit<SiteEntryRow, 'id' | 'status' | 'publishedAt' | 'kind'>>;
export const getSiteEntriesAdmin = (kind: EntryKind) => get<SiteEntryRow[]>('/site-admin/entries', { kind });
export const createSiteEntry = (kind: EntryKind, body: SiteEntryInput) => post<SiteEntryRow>('/site-admin/entries', { kind, ...body });
export const updateSiteEntry = (id: string, body: SiteEntryInput) => patch<SiteEntryRow>(`/site-admin/entries/${id}`, body);
export const setSiteEntryStatus = (id: string, status: SiteStatus) => post<SiteEntryRow>(`/site-admin/entries/${id}/status`, { status });
export const deleteSiteEntry = async (id: string) => (await apiClient.delete(`/site-admin/entries/${id}`)).data;

// النص الإنجليزي لمحتوى الموقع: حقل لكل نص، والأصل العربي لا يتغيّر.
export type SiteEnglishEntity = 'SETTING' | 'ITEM' | 'NEWS' | 'ENTRY' | 'TESTIMONIAL' | 'PROFILE';
export const getSiteEnglishRefs = (entity: SiteEnglishEntity) => get<string[]>(`/site-admin/translations/${entity}`);
export const getSiteEnglish = (entity: SiteEnglishEntity, refId: string) => get<Record<string, string>>(`/site-admin/translations/${entity}/${refId}`);
export const saveSiteEnglish = (entity: SiteEnglishEntity, refId: string, values: Record<string, string>) => put<{ updated: number }>(`/site-admin/translations/${entity}/${refId}`, { values });
