import { tr, trTerm } from '../i18n/index.js';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { SiteMediaService } from './site-media.service.js';
import { SETTINGS_REF, SETTING_DEFS, SETTING_KEYS, TRANSLATABLE } from './site.constants.js';
import { ENTRY_CATEGORIES, MAX_GALLERY, MAX_VIDEOS, VIDEO_FILE_RE, YOUTUBE_RE } from './site.constants.js';
import type { CreateEntryDto, UpdateEntryDto, CreateItemDto, CreateNewsDto, CreateTestimonialDto, UpdateItemDto, UpdateNewsDto, UpdateTestimonialDto, UpsertProfileDto } from './dto/site.dto.js';

type Status = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
const PROFILE_KINDS = ['COLLEGE', 'DEPARTMENT', 'PROGRAM'] as const;

// إدارة محتوى الموقع (مدير النظام فقط). لا حذف نهائي: كل تغيير حالة يُسجَّل بالتدقيق.
@Injectable()
export class SiteAdminService {
  constructor(private readonly prisma: PrismaService, private readonly media: SiteMediaService) {}

  private audit(tx: any, action: string, entity: string, entityId: string, userId: string, details?: Record<string, unknown>) {
    return tx.auditLog.create({ data: { action, entity, entityId, userId, details: details ? JSON.stringify(details) : undefined } });
  }

  // ---------- رئيسية محرر الموقع ----------
  // أعداد حقيقية، وآخر التعديلات من سجل العمليات، وتنبيهات بما يحتاج إلى متابعة.
  async overview(edits: number) {
    const week = new Date(Date.now() - 7 * 86400000); const count = { _all: true as const };
    const oldDraft = { status: 'DRAFT' as const, updatedAt: { lt: week } }; const noCover = { status: 'PUBLISHED' as const, coverMediaId: null };
    const [news, entries, items, testimonials, media, uploads, noAlt, messages, oldNews, oldEntries, oldQuotes, newsNoCover, soon, logs] = await Promise.all([
      this.prisma.siteNews.groupBy({ by: ['type', 'status'], _count: count }), this.prisma.siteEntry.groupBy({ by: ['kind', 'status'], _count: count }), this.prisma.siteContentItem.groupBy({ by: ['status'], _count: count }), this.prisma.siteTestimonial.groupBy({ by: ['status'], _count: count }),
      this.prisma.siteMedia.count({ where: { isArchived: false } }), this.prisma.siteMedia.count({ where: { isArchived: false, createdAt: { gte: week } } }), this.prisma.siteMedia.count({ where: { isArchived: false, mimeType: { startsWith: 'image/' }, altText: null } }),
      this.prisma.siteContactMessage.count({ where: { status: 'NEW' } }),
      this.prisma.siteNews.count({ where: oldDraft }), this.prisma.siteEntry.groupBy({ by: ['kind'], where: oldDraft, _count: { _all: true } }), this.prisma.siteTestimonial.count({ where: oldDraft }),
      this.prisma.siteNews.count({ where: noCover }), this.prisma.siteEntry.count({ where: { kind: 'EVENT', status: 'PUBLISHED', startsAt: { gte: new Date(), lt: new Date(Date.now() + 7 * 86400000) } } }),
      this.prisma.auditLog.findMany({ where: { entity: { startsWith: 'Site' } }, orderBy: { createdAt: 'desc' }, take: edits, select: { id: true, action: true, entity: true, entityId: true, userId: true, details: true, createdAt: true } }),
    ]);
    const n = (rows: Array<{ status: string; _count: { _all: number } }>, status: string) => rows.reduce((sum, r) => sum + (r.status === status ? r._count._all : 0), 0);
    const oldBy = new Map(oldEntries.map((r) => [r.kind as string, r._count._all]));
    const alerts = [
      { code: 'MESSAGES', count: messages }, { code: 'OLD_NEWS', count: oldNews }, { code: 'OLD_EVENT', count: oldBy.get('EVENT') ?? 0 }, { code: 'OLD_RESEARCH', count: oldBy.get('RESEARCH') ?? 0 },
      { code: 'OLD_GRADUATES', count: (oldBy.get('GRADUATE_STORY') ?? 0) + (oldBy.get('GRADUATE_NEWS') ?? 0) }, { code: 'OLD_CAMPUS', count: oldBy.get('CAMPUS') ?? 0 }, { code: 'OLD_TESTIMONIAL', count: oldQuotes },
      { code: 'EVENTS_SOON', count: soon }, { code: 'NEWS_NO_COVER', count: newsNoCover }, { code: 'NO_ALT', count: noAlt }, { code: 'UPLOADS', count: uploads },
    ].filter((a) => a.count > 0);
    return {
      stats: { published: n(news, 'PUBLISHED') + n(entries, 'PUBLISHED'), drafts: n(news, 'DRAFT') + n(entries, 'DRAFT') + n(testimonials, 'DRAFT') + n(items, 'DRAFT'), items: n(items, 'PUBLISHED'), media },
      // توزيع المنشور والمسودات على أقسام اللوحة.
      sections: [
        { code: 'NEWS', rows: news.filter((r) => r.type === 'NEWS') }, { code: 'ANNOUNCEMENT', rows: news.filter((r) => r.type !== 'NEWS') }, { code: 'EVENT', rows: entries.filter((r) => r.kind === 'EVENT') }, { code: 'RESEARCH', rows: entries.filter((r) => r.kind === 'RESEARCH') },
        { code: 'GRADUATES', rows: entries.filter((r) => r.kind === 'GRADUATE_STORY' || r.kind === 'GRADUATE_NEWS') }, { code: 'CAMPUS', rows: entries.filter((r) => r.kind === 'CAMPUS') }, { code: 'TESTIMONIAL', rows: testimonials }, { code: 'ITEM', rows: items },
      ].map((x) => ({ code: x.code, published: n(x.rows, 'PUBLISHED'), drafts: n(x.rows, 'DRAFT') })),
      alerts, edits: await this.namedEdits(logs),
    };
  }

  // سجل العمليات يحفظ رقم العنصر، والمحرر يحتاج اسمه: نجلب الأسماء دفعة واحدة، وما حُذف يبقى اسمه من تفاصيل العملية.
  private async namedEdits(logs: Array<{ id: string; action: string; entity: string; entityId: string | null; userId: string | null; details: string | null; createdAt: Date }>) {
    const ids = (entity: string) => ({ where: { id: { in: logs.filter((l) => l.entity === entity && l.entityId).map((l) => l.entityId!) } } });
    const [news, entries, items, quotes, media, messages, profiles, users] = await Promise.all([
      this.prisma.siteNews.findMany({ ...ids('SiteNews'), select: { id: true, title: true } }), this.prisma.siteEntry.findMany({ ...ids('SiteEntry'), select: { id: true, title: true } }), this.prisma.siteContentItem.findMany({ ...ids('SiteContentItem'), select: { id: true, title: true } }),
      this.prisma.siteTestimonial.findMany({ ...ids('SiteTestimonial'), select: { id: true, name: true } }), this.prisma.siteMedia.findMany({ ...ids('SiteMedia'), select: { id: true, fileName: true } }), this.prisma.siteContactMessage.findMany({ ...ids('SiteContactMessage'), select: { id: true, name: true } }),
      this.prisma.siteAcademicProfile.findMany({ ...ids('SiteAcademicProfile'), select: { id: true, refId: true } }), this.prisma.user.findMany({ where: { id: { in: [...new Set(logs.flatMap((l) => (l.userId ? [l.userId] : [])))] } }, select: { id: true, displayName: true, username: true } }),
    ]);
    const refs = { where: { id: { in: profiles.map((p) => p.refId) } }, select: { id: true, nameAr: true } };
    const units = new Map((await Promise.all([this.prisma.college.findMany(refs), this.prisma.department.findMany(refs), this.prisma.program.findMany(refs)])).flat().map((x) => [x.id, x.nameAr]));
    const names = new Map<string, string>([...news, ...entries, ...items].map((x): [string, string] => [x.id, x.title]).concat([...quotes, ...messages].map((x) => [x.id, x.name]), media.map((x) => [x.id, x.fileName]), profiles.map((x) => [x.id, units.get(x.refId) ?? ''])));
    const people = new Map(users.map((u) => [u.id, u.displayName || u.username || '']));
    return logs.map((l) => {
      let saved: { title?: string; to?: string } = {}; try { saved = JSON.parse(l.details ?? '{}') ?? {}; } catch { /* تفاصيل نصية قديمة */ }
      return { id: l.id, action: l.action, entity: l.entity, to: typeof saved.to === 'string' ? saved.to : null, name: (l.entityId && names.get(l.entityId)) || (typeof saved.title === 'string' ? saved.title : '') || null, by: (l.userId && people.get(l.userId)) || null, createdAt: l.createdAt };
    });
  }

  // ---------- النصوص المفردة ----------
  async getSettings() {
    const rows = await this.prisma.siteSetting.findMany();
    const values = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    return { defs: SETTING_DEFS, values };
  }

  async updateSettings(input: Record<string, string>, userId: string) {
    const entries = Object.entries(input);
    for (const [key, raw] of entries) {
      const def = SETTING_DEFS.find((item) => item.key === key);
      if (!def || !SETTING_KEYS.has(key)) throw new BadRequestException(tr('site:unknownFieldKey', { key }));
      if (typeof raw !== 'string') throw new BadRequestException(tr('site:invalidValueLabel', { label: trTerm(def.label) }));
      if (raw.length > def.max) throw new BadRequestException(tr('site:labelIsLongerThanMaxCharacters', { label: trTerm(def.label), max: def.max }));
      const value = raw.trim();
      if (value && def.kind === 'url' && !/^https:\/\/[^\s]+$/i.test(value)) throw new BadRequestException(tr('site:labelMustBeAnHttpsLink', { label: trTerm(def.label) }));
      if (value && def.kind === 'link' && !(/^\/(?!\/)[^\s]*$/.test(value) || /^https:\/\/[^\s]+$/i.test(value))) throw new BadRequestException(tr('site:labelMustStartWithInternalPageOr', { label: trTerm(def.label) }));
      if (value && def.key === 'contactEmail' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new BadRequestException(tr('common:theEmailIsNotValid'));
      if (value && def.kind === 'media') await this.media.assertImage(value);
    }
    return this.prisma.$transaction(async (tx) => {
      for (const [key, raw] of entries) {
        const value = raw.trim();
        await tx.siteSetting.upsert({ where: { key }, update: { value, updatedById: userId }, create: { key, value, updatedById: userId } });
      }
      await this.audit(tx, 'SITE_SETTINGS_UPDATED', 'SiteSetting', 'settings', userId, { keys: entries.map(([key]) => key) });
      return { updated: entries.length };
    });
  }

  // ---------- النص الإنجليزي للمحتوى ----------
  private translatable(entity: string) {
    const fields = Object.hasOwn(TRANSLATABLE, entity) ? TRANSLATABLE[entity] : undefined;
    if (!fields) throw new BadRequestException(tr('site:unknownType'));
    return fields;
  }

  // ما له نص إنجليزي من هذا النوع: لوسم الصفوف في اللوحة.
  async translatedRefs(entity: string) {
    this.translatable(entity);
    const rows = await this.prisma.siteTranslation.findMany({ where: { entity, value: { not: '' } }, distinct: ['refId'], select: { refId: true } });
    return rows.map((row) => row.refId);
  }

  async translation(entity: string, refId: string) {
    this.translatable(entity);
    const rows = await this.prisma.siteTranslation.findMany({ where: { entity, refId }, select: { field: true, value: true } });
    return Object.fromEntries(rows.map((row) => [row.field, row.value]));
  }

  // سجل العمليات يُنسب للعنصر نفسه ليظهر باسمه في آخر التعديلات.
  private async translationTarget(entity: string, refId: string): Promise<[string, string]> {
    const byId = { where: { id: refId }, select: { id: true } };
    if (entity === 'SETTING') { if (refId === SETTINGS_REF) return ['SiteSetting', refId]; }
    else if (entity === 'ITEM') { if (await this.prisma.siteContentItem.findUnique(byId)) return ['SiteContentItem', refId]; }
    else if (entity === 'NEWS') { if (await this.prisma.siteNews.findUnique(byId)) return ['SiteNews', refId]; }
    else if (entity === 'ENTRY') { if (await this.prisma.siteEntry.findUnique(byId)) return ['SiteEntry', refId]; }
    else if (entity === 'TESTIMONIAL') { if (await this.prisma.siteTestimonial.findUnique(byId)) return ['SiteTestimonial', refId]; }
    else {
      const found = (await this.prisma.college.findUnique(byId)) ?? (await this.prisma.department.findUnique(byId)) ?? (await this.prisma.program.findUnique(byId));
      if (found) return ['SiteAcademicProfile', (await this.prisma.siteAcademicProfile.findFirst({ where: { refId }, select: { id: true } }))?.id ?? refId];
    }
    throw new NotFoundException(tr('common:itDoesNotExist'));
  }

  async saveTranslation(entity: string, refId: string, input: Record<string, string>, userId: string) {
    const fields = this.translatable(entity);
    const entries = Object.entries(input);
    for (const [field, raw] of entries) {
      const max = Object.hasOwn(fields, field) ? fields[field] : undefined;
      if (max === undefined) throw new BadRequestException(tr('site:unknownFieldKey', { key: field }));
      if (typeof raw !== 'string') throw new BadRequestException(tr('site:invalidValueLabel', { label: field }));
      if (raw.trim().length > max) throw new BadRequestException(tr('site:theEnglishTextIsLongerThan', { max }));
    }
    const [target, targetId] = await this.translationTarget(entity, refId);
    return this.prisma.$transaction(async (tx) => {
      for (const [field, raw] of entries) {
        const data = { value: raw.trim(), updatedById: userId };
        await tx.siteTranslation.upsert({ where: { entity_refId_field: { entity, refId, field } }, update: data, create: { entity, refId, field, ...data } });
      }
      await this.audit(tx, 'SITE_ENGLISH_UPDATED', target, targetId, userId, { fields: entries.map(([field]) => field) });
      return { updated: entries.length };
    });
  }

  // ---------- عناصر المحتوى (أرقام، قيم، أهداف، مراحل، خطوات، أسئلة) ----------
  listItems(kind?: string) {
    return this.prisma.siteContentItem.findMany({ where: kind ? { kind: kind as 'FAQ' } : {}, orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }] });
  }

  // الهيكل التنظيمي: «الحقل الإضافي» معرّف الوحدة الأعلى (فارغ للجذر). الرابط السريع: مسار داخلي أو https.
  private async checkItemExtra(kind: string, extra: string | undefined, selfId?: string) {
    const value = extra?.trim() ?? '';
    if (kind === 'QUICK_LINK') {
      if (!value || !(/^\/(?!\/)/.test(value) || /^https:\/\/[^\s]+$/i.test(value))) throw new BadRequestException(tr('site:theLinkMustStartWithInternalPage'));
    }
    if (kind === 'ORG_NODE' && value) {
      if (value === selfId) throw new BadRequestException(tr('site:aUnitCannotBelongToItself'));
      let cursor: string | null = value;
      for (let depth = 0; cursor && depth < 12; depth += 1) {
        const parent: { id: string; kind: string; extra: string | null } | null = await this.prisma.siteContentItem.findUnique({ where: { id: cursor }, select: { id: true, kind: true, extra: true } });
        if (!parent || parent.kind !== 'ORG_NODE') throw new BadRequestException(tr('site:theParentUnitDoesNotExist'));
        if (selfId && parent.extra === selfId) throw new BadRequestException(tr('site:thisChoiceCreatesAClosedLoopIn'));
        cursor = parent.extra;
      }
    }
  }

  async createItem(dto: CreateItemDto, userId: string) {
    await this.checkItemExtra(dto.kind, dto.extra);
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.siteContentItem.create({ data: { kind: dto.kind, title: dto.title.trim(), text: dto.text?.trim() ?? '', extra: dto.extra?.trim() || null, sortOrder: dto.sortOrder ?? 0, status: dto.status ?? 'PUBLISHED', updatedById: userId } });
      await this.audit(tx, 'SITE_ITEM_CREATED', 'SiteContentItem', item.id, userId, { kind: item.kind, title: item.title });
      return item;
    });
  }

  async updateItem(id: string, dto: UpdateItemDto, userId: string) {
    const found = await this.prisma.siteContentItem.findUnique({ where: { id }, select: { id: true, kind: true } });
    if (!found) throw new NotFoundException(tr('common:theItemDoesNotExist'));
    if (dto.extra !== undefined) await this.checkItemExtra(found.kind, dto.extra, id);
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.siteContentItem.update({ where: { id }, data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}), ...(dto.text !== undefined ? { text: dto.text.trim() } : {}),
        ...(dto.extra !== undefined ? { extra: dto.extra.trim() || null } : {}), ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}), updatedById: userId,
      } });
      await this.audit(tx, 'SITE_ITEM_UPDATED', 'SiteContentItem', id, userId);
      return item;
    });
  }

  async setItemStatus(id: string, status: Status, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.siteContentItem.findUnique({ where: { id }, select: { id: true, status: true } });
      if (!found) throw new NotFoundException(tr('common:theItemDoesNotExist'));
      const item = await tx.siteContentItem.update({ where: { id }, data: { status, updatedById: userId } });
      await this.audit(tx, 'SITE_ITEM_STATUS', 'SiteContentItem', id, userId, { from: found.status, to: status });
      return item;
    });
  }

  // ---------- الأخبار والإعلانات ----------
  listNews() {
    return this.prisma.siteNews.findMany({ orderBy: [{ createdAt: 'desc' }], take: 300 });
  }

  async createNews(dto: CreateNewsDto, userId: string) {
    const coverMediaId = await this.media.assertImage(dto.coverMediaId);
    return this.prisma.$transaction(async (tx) => {
      const news = await tx.siteNews.create({ data: { type: dto.type ?? 'NEWS', title: dto.title.trim(), category: dto.category?.trim() ?? '', summary: dto.summary?.trim() ?? '', body: dto.body?.trim() ?? '', coverMediaId, status: 'DRAFT', updatedById: userId } });
      await this.audit(tx, 'SITE_NEWS_CREATED', 'SiteNews', news.id, userId, { title: news.title });
      return news;
    });
  }

  async updateNews(id: string, dto: UpdateNewsDto, userId: string) {
    const found = await this.prisma.siteNews.findUnique({ where: { id }, select: { id: true } });
    if (!found) throw new NotFoundException(tr('site:theNewsItemDoesNotExist'));
    const coverMediaId = dto.coverMediaId === undefined ? undefined : await this.media.assertImage(dto.coverMediaId);
    return this.prisma.$transaction(async (tx) => {
      const news = await tx.siteNews.update({ where: { id }, data: {
        ...(dto.type !== undefined ? { type: dto.type } : {}), ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.category !== undefined ? { category: dto.category.trim() } : {}), ...(dto.summary !== undefined ? { summary: dto.summary.trim() } : {}), ...(dto.body !== undefined ? { body: dto.body.trim() } : {}),
        ...(coverMediaId !== undefined ? { coverMediaId } : {}), updatedById: userId,
      } });
      await this.audit(tx, 'SITE_NEWS_UPDATED', 'SiteNews', id, userId);
      return news;
    });
  }

  // النشر يضع تاريخ النشر أول مرة. الأرشفة تخفيه من العامة ويمكن إعادته.
  async setNewsStatus(id: string, status: Status, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.siteNews.findUnique({ where: { id }, select: { id: true, status: true, publishedAt: true, title: true } });
      if (!found) throw new NotFoundException(tr('site:theNewsItemDoesNotExist'));
      if (status === 'PUBLISHED' && !found.title.trim()) throw new BadRequestException(tr('site:enterTheNewsTitleBeforePublishing'));
      const news = await tx.siteNews.update({ where: { id }, data: { status, updatedById: userId, ...(status === 'PUBLISHED' && !found.publishedAt ? { publishedAt: new Date() } : {}) } });
      await this.audit(tx, 'SITE_NEWS_STATUS', 'SiteNews', id, userId, { from: found.status, to: status });
      return news;
    });
  }

  // ---------- الشهادات ----------
  listTestimonials() {
    return this.prisma.siteTestimonial.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }] });
  }

  createTestimonial(dto: CreateTestimonialDto, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.siteTestimonial.create({ data: { text: dto.text.trim(), name: dto.name.trim(), role: dto.role?.trim() ?? '', sortOrder: dto.sortOrder ?? 0, status: 'DRAFT', updatedById: userId } });
      await this.audit(tx, 'SITE_TESTIMONIAL_CREATED', 'SiteTestimonial', row.id, userId);
      return row;
    });
  }

  async updateTestimonial(id: string, dto: UpdateTestimonialDto, userId: string) {
    const found = await this.prisma.siteTestimonial.findUnique({ where: { id }, select: { id: true } });
    if (!found) throw new NotFoundException(tr('site:theTestimonialDoesNotExist'));
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.siteTestimonial.update({ where: { id }, data: {
        ...(dto.text !== undefined ? { text: dto.text.trim() } : {}), ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.role !== undefined ? { role: dto.role.trim() } : {}), ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}), updatedById: userId,
      } });
      await this.audit(tx, 'SITE_TESTIMONIAL_UPDATED', 'SiteTestimonial', id, userId);
      return row;
    });
  }

  async setTestimonialStatus(id: string, status: Status, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.siteTestimonial.findUnique({ where: { id }, select: { id: true, status: true } });
      if (!found) throw new NotFoundException(tr('site:theTestimonialDoesNotExist'));
      const row = await tx.siteTestimonial.update({ where: { id }, data: { status, updatedById: userId } });
      await this.audit(tx, 'SITE_TESTIMONIAL_STATUS', 'SiteTestimonial', id, userId, { from: found.status, to: status });
      return row;
    });
  }

  // ---------- الكليات والأقسام والبرامج (الأسماء من الهيكل الأكاديمي، والنبذة والصورة والظهور من الموقع) ----------
  async academic() {
    const [colleges, profiles] = await Promise.all([
      this.prisma.college.findMany({
        where: { isActive: true }, orderBy: { createdAt: 'asc' },
        select: { id: true, nameAr: true, departments: { where: { isActive: true }, orderBy: { createdAt: 'asc' }, select: { id: true, nameAr: true, programs: { where: { isActive: true }, orderBy: { createdAt: 'asc' }, select: { id: true, nameAr: true } } } } },
      }),
      this.prisma.siteAcademicProfile.findMany(),
    ]);
    const profile = (kind: string, refId: string) => {
      const row = profiles.find((item) => item.kind === kind && item.refId === refId);
      return { summary: row?.summary ?? '', details: row?.details ?? '', mediaId: row?.mediaId ?? null, sortOrder: row?.sortOrder ?? 0, // الكلية لا تظهر إلا بقرار صريح، أما القسم والبرنامج فيظهران تحت كلية ظاهرة ما لم يُخفَيا
      isVisible: row?.isVisible ?? kind !== 'COLLEGE', saved: Boolean(row) };
    };
    return colleges.map((college) => ({
      id: college.id, nameAr: college.nameAr, ...profile('COLLEGE', college.id),
      departments: college.departments.map((department) => ({
        id: department.id, nameAr: department.nameAr, ...profile('DEPARTMENT', department.id),
        programs: department.programs.map((program) => ({ id: program.id, nameAr: program.nameAr, ...profile('PROGRAM', program.id) })),
      })),
    }));
  }

  async upsertProfile(kind: string, refId: string, dto: UpsertProfileDto, userId: string) {
    if (!(PROFILE_KINDS as readonly string[]).includes(kind)) throw new BadRequestException(tr('site:unknownType'));
    const exists = kind === 'COLLEGE' ? await this.prisma.college.findUnique({ where: { id: refId }, select: { id: true } })
      : kind === 'DEPARTMENT' ? await this.prisma.department.findUnique({ where: { id: refId }, select: { id: true } })
        : await this.prisma.program.findUnique({ where: { id: refId }, select: { id: true } });
    if (!exists) throw new NotFoundException(tr('site:theItemDoesNotExistInThe'));
    const mediaId = dto.mediaId === undefined ? undefined : await this.media.assertImage(dto.mediaId);
    return this.prisma.$transaction(async (tx) => {
      const data = {
        ...(dto.summary !== undefined ? { summary: dto.summary.trim() } : {}), ...(dto.details !== undefined ? { details: dto.details.trim() } : {}), ...(mediaId !== undefined ? { mediaId } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}), ...(dto.isVisible !== undefined ? { isVisible: dto.isVisible } : {}), updatedById: userId,
      };
      const row = await tx.siteAcademicProfile.upsert({ where: { kind_refId: { kind: kind as 'COLLEGE', refId } }, update: data, create: { kind: kind as 'COLLEGE', refId, isVisible: kind !== 'COLLEGE', ...data } });
      await this.audit(tx, 'SITE_PROFILE_UPDATED', 'SiteAcademicProfile', row.id, userId, { kind, refId, isVisible: row.isVisible });
      return row;
    });
  }

  // ---------- رسائل التواصل ----------
  listMessages(status?: string) {
    return this.prisma.siteContactMessage.findMany({ where: status ? { status: status as 'NEW' } : {}, orderBy: { createdAt: 'desc' }, take: 300, select: { id: true, name: true, contact: true, subject: true, message: true, status: true, createdAt: true, handledAt: true, replyText: true, repliedAt: true } });
  }

  async setMessageStatus(id: string, status: 'NEW' | 'READ' | 'ARCHIVED', userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.siteContactMessage.findUnique({ where: { id }, select: { id: true, status: true } });
      if (!found) throw new NotFoundException(tr('site:theMessageDoesNotExist'));
      const row = await tx.siteContactMessage.update({ where: { id }, data: { status, handledById: status === 'NEW' ? null : userId, handledAt: status === 'NEW' ? null : new Date() }, select: { id: true, status: true } });
      await this.audit(tx, 'SITE_MESSAGE_STATUS', 'SiteContactMessage', id, userId, { from: found.status, to: status });
      return row;
    });
  }

  async replyToMessage(id: string, replyText: string, userId: string) {
    const text = replyText.trim();
    if (text.length < 2) throw new BadRequestException(tr('site:enterTheReplyText'));
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.siteContactMessage.findUnique({ where: { id }, select: { id: true, status: true } });
      if (!found) throw new NotFoundException(tr('site:theMessageDoesNotExist'));
      const now = new Date();
      const row = await tx.siteContactMessage.update({ where: { id }, data: { status: 'REPLIED', replyText: text, repliedById: userId, repliedAt: now, handledById: userId, handledAt: now }, select: { id: true, status: true, repliedAt: true } });
      await this.audit(tx, 'SITE_MESSAGE_REPLY', 'SiteContactMessage', id, userId, { from: found.status });
      return row;
    });
  }

  // ---------- الفعاليات والبحث العلمي والخريجون والحياة الجامعية ----------
  listEntries(kind?: string) {
    return this.prisma.siteEntry.findMany({ where: kind ? { kind: kind as 'EVENT' } : {}, orderBy: [{ kind: 'asc' }, { startsAt: 'desc' }, { createdAt: 'desc' }], take: 500 });
  }

  private parseDate(value: string | null | undefined, label: string) {
    if (value === undefined) return undefined;
    if (value === null || value === '') return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new BadRequestException(tr('site:labelIsNotValid', { label: trTerm(label) }));
    return date;
  }

  private async gallery(ids: string[] | undefined) {
    if (ids === undefined) return undefined;
    const unique = [...new Set(ids)].slice(0, MAX_GALLERY);
    if (unique.length === 0) return [];
    const rows = await this.prisma.siteMedia.findMany({ where: { id: { in: unique }, isArchived: false, mimeType: { startsWith: 'image/' } }, select: { id: true } });
    if (rows.length !== unique.length) throw new BadRequestException(tr('site:oneOfTheGalleryImagesDoesNot'));
    return unique;
  }

  private checkVideos(list: string[] | undefined) {
    if (list === undefined) return undefined;
    const clean = [...new Set(list.map((value) => value.trim()).filter(Boolean))];
    if (clean.length > MAX_VIDEOS) throw new BadRequestException(tr('site:theMaximumIsV0VideoLinks', { v0: MAX_VIDEOS }));
    for (const link of clean) if (!YOUTUBE_RE.test(link) && !VIDEO_FILE_RE.test(link)) throw new BadRequestException(tr('site:theVideoLinkMustBeFromYoutube2'));
    return clean;
  }

  private checkCategory(kind: string, category: string | undefined) {
    const allowed = ENTRY_CATEGORIES[kind as keyof typeof ENTRY_CATEGORIES] ?? [];
    if (category && allowed.length > 0 && !allowed.includes(category)) throw new BadRequestException(tr('site:thisCategoryIsUnknownForThisType'));
  }

  private checkDates(startsAt: Date | null | undefined, endsAt: Date | null | undefined) {
    if (startsAt && endsAt && endsAt < startsAt) throw new BadRequestException(tr('site:theEndDateIsBeforeTheStart'));
  }

  async createEntry(dto: CreateEntryDto, userId: string) {
    this.checkCategory(dto.kind, dto.category?.trim());
    const startsAt = this.parseDate(dto.startsAt, 'تاريخ البداية');
    const endsAt = this.parseDate(dto.endsAt, 'تاريخ النهاية');
    this.checkDates(startsAt, endsAt);
    const coverMediaId = await this.media.assertImage(dto.coverMediaId);
    const galleryIds = (await this.gallery(dto.galleryIds)) ?? [];
    const videos = this.checkVideos(dto.videos) ?? [];
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.siteEntry.create({ data: {
        kind: dto.kind, category: dto.category?.trim() ?? '', title: dto.title.trim(), summary: dto.summary?.trim() ?? '', body: dto.body?.trim() ?? '', location: dto.location?.trim() ?? '',
        startsAt: startsAt ?? null, endsAt: endsAt ?? null, coverMediaId, galleryIds, videos, sortOrder: dto.sortOrder ?? 0, status: 'DRAFT', updatedById: userId,
      } });
      await this.audit(tx, 'SITE_ENTRY_CREATED', 'SiteEntry', row.id, userId, { kind: row.kind, title: row.title });
      return row;
    });
  }

  async updateEntry(id: string, dto: UpdateEntryDto, userId: string) {
    const found = await this.prisma.siteEntry.findUnique({ where: { id }, select: { id: true, kind: true, startsAt: true, endsAt: true } });
    if (!found) throw new NotFoundException(tr('common:theItemDoesNotExist'));
    this.checkCategory(found.kind, dto.category?.trim());
    const startsAt = this.parseDate(dto.startsAt, 'تاريخ البداية');
    const endsAt = this.parseDate(dto.endsAt, 'تاريخ النهاية');
    this.checkDates(startsAt === undefined ? found.startsAt : startsAt, endsAt === undefined ? found.endsAt : endsAt);
    const coverMediaId = dto.coverMediaId === undefined ? undefined : await this.media.assertImage(dto.coverMediaId);
    const galleryIds = await this.gallery(dto.galleryIds);
    const videos = this.checkVideos(dto.videos);
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.siteEntry.update({ where: { id }, data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}), ...(dto.category !== undefined ? { category: dto.category.trim() } : {}),
        ...(dto.summary !== undefined ? { summary: dto.summary.trim() } : {}), ...(dto.body !== undefined ? { body: dto.body.trim() } : {}), ...(dto.location !== undefined ? { location: dto.location.trim() } : {}),
        ...(startsAt !== undefined ? { startsAt } : {}), ...(endsAt !== undefined ? { endsAt } : {}), ...(coverMediaId !== undefined ? { coverMediaId } : {}),
        ...(galleryIds !== undefined ? { galleryIds } : {}), ...(videos !== undefined ? { videos } : {}), ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}), updatedById: userId,
      } });
      await this.audit(tx, 'SITE_ENTRY_UPDATED', 'SiteEntry', id, userId);
      return row;
    });
  }

  async setEntryStatus(id: string, status: Status, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.siteEntry.findUnique({ where: { id }, select: { id: true, status: true, publishedAt: true, title: true, kind: true, startsAt: true } });
      if (!found) throw new NotFoundException(tr('common:theItemDoesNotExist'));
      if (status === 'PUBLISHED' && !found.title.trim()) throw new BadRequestException(tr('site:enterTheTitleBeforePublishing'));
      if (status === 'PUBLISHED' && found.kind === 'EVENT' && !found.startsAt) throw new BadRequestException(tr('site:setTheEventDateBeforePublishing'));
      const row = await tx.siteEntry.update({ where: { id }, data: { status, updatedById: userId, ...(status === 'PUBLISHED' && !found.publishedAt ? { publishedAt: new Date() } : {}) } });
      await this.audit(tx, 'SITE_ENTRY_STATUS', 'SiteEntry', id, userId, { from: found.status, to: status });
      return row;
    });
  }

  // الحذف النهائي مسموح لهذه الأنواع (الفعاليات وغيرها) ويُسجَّل بالتدقيق.
  async deleteEntry(id: string, userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.siteEntry.findUnique({ where: { id }, select: { id: true, title: true, kind: true } });
      if (!found) throw new NotFoundException(tr('common:theItemDoesNotExist'));
      await tx.siteEntry.delete({ where: { id } });
      await this.audit(tx, 'SITE_ENTRY_DELETED', 'SiteEntry', id, userId, { kind: found.kind, title: found.title });
      return { ok: true };
    });
  }
}
