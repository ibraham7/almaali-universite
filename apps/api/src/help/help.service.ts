import { tr, trLater, trTerm } from '../i18n/index.js';
import { BadRequestException, Injectable, Logger, NotFoundException, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccessControlService, type Actor } from '../access-control/access-control.service.js';
import { need, text } from '../hr/hr-core.service.js';
import { notifyAfter } from '../notifications/notify.js';
import { detectMedia, type UploadedBinary } from '../site/site-media.service.js';
import { STARTER_GUIDES, guideText } from './help.guides.js';
import { CATEGORIES, allPanels, canSeeGuide, pagesOf, type PanelDef, type Viewer } from './help.panels.js';

export const EDIT = 'help.guides.update'; export const PUBLISH = 'help.publishing.approve'; export const REQUESTS = 'help.requests.manage';
export const MAX_IMAGE = 5 * 1024 * 1024;
const ADMINS = ['SUPER_ADMIN', 'SYSTEM_ADMIN'];
type Body = Record<string, unknown>; type Tx = Prisma.TransactionClient;
export interface TopicShot { id: string; title: string; body: string; videoUrl: string | null; mediaIds: string[] }
export interface Snapshot { title: string; summary: string; topics: TopicShot[] }

const YOUTUBE = /^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/;
const shot = (t: TopicShot): TopicShot => ({ id: t.id, title: t.title, body: t.body, videoUrl: t.videoUrl, mediaIds: t.mediaIds });
const same = (a: TopicShot, b?: TopicShot) => Boolean(b) && JSON.stringify(shot(a)) === JSON.stringify(shot(b!));
const list = (v: unknown, max: number) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 100))].slice(0, max) : []);
// multer يفك أسماء الملفات كـ latin1.
const arabicName = (n: string) => { const u = Buffer.from(n, 'latin1').toString('utf8'); return (u.includes('\uFFFD') ? n : u).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 100) || 'صورة'; };

export type PanelState = 'DONE' | 'PROGRESS' | 'NONE';
// نسبة توثيق اللوحة: الموضوعات المنشورة كما هي، من كل موضوعاتها وصفحاتها الجديدة التي لم تُراجع.
export function coverage(guides: Array<{ topics: TopicShot[]; published: TopicShot[] | null }>, newPages: number): { state: PanelState; percent: number; topics: number } {
  const topics = guides.reduce((n, g) => n + g.topics.length, 0);
  if (!guides.length) return { state: 'NONE', percent: 0, topics };
  const done = guides.reduce((n, g) => n + g.topics.filter((t) => same(t, g.published?.find((p) => p.id === t.id))).length, 0);
  const total = topics + newPages; const percent = total ? Math.floor((done / total) * 100) : 0;
  return { state: percent === 100 ? 'DONE' : 'PROGRESS', percent, topics };
}

@Injectable()
export class HelpService implements OnModuleInit {
  private readonly log = new Logger('Help');
  constructor(private readonly prisma: PrismaService, private readonly access: AccessControlService) {}

  async onModuleInit() { try { await this.discover(); } catch (e) { this.log.error(`تعذر اكتشاف اللوحات: ${e instanceof Error ? e.message : String(e)}`); } }

  // اللوحات الجديدة: تُسجَّل مرة واحدة، ويُنشر دليلها الابتدائي إن وُجد، ويُنبَّه مسؤول التوثيق بما أُضيف بعد التشغيل الأول.
  async discover(panels = allPanels()) {
    const known = new Set((await this.prisma.helpPanel.findMany({ select: { key: true } })).map((p) => p.key)); const first = known.size === 0; const added: PanelDef[] = [];
    if (first) await this.prisma.helpCategory.createMany({ data: CATEGORIES.map((c, i) => ({ ...c, sortOrder: i })), skipDuplicates: true });
    for (const p of panels.filter((x) => !known.has(x.key))) {
      const starter = STARTER_GUIDES[p.key];
      await this.prisma.$transaction(async (tx) => {
        await tx.helpPanel.create({ data: { key: p.key, reviewedPages: starter ? [...pagesOf(p).keys()] : [] } });
        if (!starter) return;
        const topics = starter.topics.map(([title, body], i) => ({ id: randomUUID(), title, body, videoUrl: null, mediaIds: [] as string[], sortOrder: i }));
        const categoryId = (await tx.helpCategory.findUnique({ where: { id: p.category }, select: { id: true } }))?.id ?? null;
        const now = new Date();
        await tx.helpGuide.create({ data: { panelKey: p.key, categoryId, title: starter.title, summary: starter.summary, status: 'PUBLISHED', version: 1, hasChanges: false, publishedAt: now, topics: { create: topics }, versions: { create: { version: 1, note: 'النسخة الأولى', snapshot: { title: starter.title, summary: starter.summary, topics: topics.map(shot) } as unknown as Prisma.InputJsonValue } } } });
      });
      added.push(p);
    }
    if (!first && added.length) await notifyAfter(this.prisma, await this.managers(EDIT), { kind: 'HELP_PANEL', title: trLater('site:newDashboardsInTheSystem'), body: added.map((p) => p.label).join('، '), link: '/help-center?tab=panels' });
    return added.map((p) => p.key);
  }

  private async managers(key: string) {
    const now = new Date();
    const rows = await this.prisma.roleAssignment.findMany({ where: { isActive: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }], jobRole: { isActive: true, permissions: { some: { permission: { key } } } }, user: { status: 'ACTIVE' } }, select: { userId: true } });
    const grants = await this.prisma.userPermissionOverride.findMany({ where: { isActive: true, effect: 'GRANT', permission: { key }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }], user: { status: 'ACTIVE' } }, select: { userId: true } });
    return [...new Set([...rows, ...grants].map((x) => x.userId))];
  }
  private async nameOf(id: string) { const u = await this.prisma.user.findUnique({ where: { id }, select: { displayName: true, username: true } }); return u?.displayName || u?.username || 'مستخدم'; }
  private audit(tx: Tx, action: string, entity: string, entityId: string, userId: string, details: object) { return tx.auditLog.create({ data: { action, entity, entityId, userId, details: JSON.stringify(details) } }); }

  /* ---------- القارئ: ما يناسب دوره فقط ---------- */

  async viewer(actor: Actor): Promise<Viewer> {
    const now = new Date();
    const [grants, teacher, jobs, user] = await Promise.all([
      this.access.grants(actor.id), this.access.isTeacher(actor.id),
      this.prisma.roleAssignment.findMany({ where: { userId: actor.id, isActive: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }], jobRole: { isActive: true } }, select: { jobRole: { select: { code: true } } } }),
      this.prisma.user.findUnique({ where: { id: actor.id }, select: { role: { select: { code: true } } } }),
    ]);
    const roles = new Set<string>([user?.role.code ?? actor.role, ...(actor.roles ?? []), ...jobs.map((j) => j.jobRole.code)]);
    return { roles, keys: [...grants.keys()], teacher, admin: ADMINS.some((r) => roles.has(r)) };
  }

  private async visible(actor: Actor) {
    const v = await this.viewer(actor); const panels = new Map(allPanels().map((p) => [p.key, p]));
    const rows = await this.prisma.helpGuide.findMany({ where: { status: 'PUBLISHED' }, include: { category: true } });
    const mine = rows.filter((g) => canSeeGuide(g, panels.get(g.panelKey), v)); if (!mine.length) return [];
    const versions = new Map((await this.prisma.helpGuideVersion.findMany({ where: { OR: mine.map((g) => ({ guideId: g.id, version: g.version })) } })).map((x) => [x.guideId, x]));
    // دليل عمل المستخدم أولاً، ثم الأدلة العامة.
    const rank = (key: string) => { const p = panels.get(key); return p?.everyone ? 2 : p?.staff ? 1 : 0; }; const order = [...panels.keys()];
    return mine.filter((g) => versions.has(g.id)).sort((a, b) => rank(a.panelKey) - rank(b.panelKey) || order.indexOf(a.panelKey) - order.indexOf(b.panelKey) || a.title.localeCompare(b.title, 'ar'))
      .map((g) => ({ id: g.id, panelKey: g.panelKey, panelLabel: panels.get(g.panelKey)?.label ?? 'لوحة', category: g.category?.nameAr ?? null, version: g.version, publishedAt: g.publishedAt, ...(versions.get(g.id)!.snapshot as unknown as Snapshot) }));
  }
  async mine(actor: Actor) {
    const guides = await this.visible(actor);
    return { guides: guides.map((g) => ({ ...g, panelLabel: trTerm(g.panelLabel), category: g.category && trTerm(g.category), title: guideText(g.title), summary: guideText(g.summary), topics: g.topics.map((t) => ({ ...t, title: guideText(t.title), body: guideText(t.body) })) })) };
  }

  async media(actor: Actor, id: string) {
    if (!(await this.access.has(actor, [EDIT])) && !(await this.visible(actor)).some((g) => g.topics.some((t) => t.mediaIds.includes(id)))) throw new NotFoundException(tr('common:theFileDoesNotExist'));
    const m = await this.prisma.helpMedia.findUnique({ where: { id } }); if (!m) throw new NotFoundException(tr('common:theFileDoesNotExist'));
    return m;
  }

  async ask(actor: Actor, b: Body) {
    const guide = (await this.visible(actor)).find((g) => g.id === b.guideId); if (!guide) throw new BadRequestException(tr('site:chooseTheGuideThatNeedsAnUpdate'));
    const body = need(b.text, 'نص الطلب', 1000); const name = await this.nameOf(actor.id);
    if ((await this.prisma.helpUpdateRequest.count({ where: { createdById: actor.id, status: 'NEW' } })) >= 10) throw new BadRequestException(tr('site:youHaveTenPendingRequestsWaitFor'));
    const row = await this.prisma.helpUpdateRequest.create({ data: { panelKey: guide.panelKey, guideId: guide.id, text: body, createdById: actor.id, createdByName: name } });
    await notifyAfter(this.prisma, await this.managers(REQUESTS), { kind: 'HELP_REQUEST', title: trLater('site:updateRequestTitle', { title: guide.title }), body: `${name}: ${body.slice(0, 120)}`, link: '/help-center?tab=requests' });
    return { id: row.id };
  }
  asked(actor: Actor) { return this.prisma.helpUpdateRequest.findMany({ where: { createdById: actor.id }, orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, text: true, status: true, reply: true, createdAt: true, handledAt: true, guide: { select: { title: true } } } }); }

  /* ---------- الإدارة ---------- */

  async panels() {
    const defs = allPanels();
    const [rows, guides, versions] = await Promise.all([this.prisma.helpPanel.findMany(), this.prisma.helpGuide.findMany({ where: { status: { not: 'ARCHIVED' } }, include: { topics: true } }), this.prisma.$queryRaw<Array<{ guideId: string; snapshot: Snapshot }>>`SELECT v."guideId", v."snapshot" FROM "HelpGuideVersion" v JOIN "HelpGuide" g ON g."id" = v."guideId" AND g."version" = v."version" WHERE g."status" = 'PUBLISHED'`]);
    const row = new Map(rows.map((r) => [r.key, r])); const pub = new Map(versions.map((v) => [v.guideId, v.snapshot.topics]));
    return defs.map((p) => {
      const mine = guides.filter((g) => g.panelKey === p.key); const seen = new Set(row.get(p.key)?.reviewedPages ?? []);
      const newPages = mine.length ? [...pagesOf(p)].filter(([k]) => !seen.has(k)).map(([, label]) => label) : [];
      return { key: p.key, label: p.label, category: p.category, excluded: row.get(p.key)?.isExcluded ?? false, addedAt: row.get(p.key)?.createdAt ?? null, guides: mine.length, newPages, ...coverage(mine.map((g) => ({ topics: g.topics, published: pub.get(g.id) ?? null })), newPages.length) };
    });
  }

  async overview() {
    const [panels, published, drafts, open, late, updates] = await Promise.all([
      this.panels(), this.prisma.helpGuide.count({ where: { status: 'PUBLISHED' } }), this.prisma.helpGuide.count({ where: { status: { not: 'ARCHIVED' }, hasChanges: true } }),
      this.prisma.helpUpdateRequest.count({ where: { status: { in: ['NEW', 'IN_PROGRESS'] } } }), this.prisma.helpUpdateRequest.count({ where: { status: 'NEW' } }),
      this.prisma.auditLog.findMany({ where: { entity: { startsWith: 'Help' } }, orderBy: { createdAt: 'desc' }, take: 6, select: { id: true, action: true, details: true, createdAt: true } }),
    ]);
    const counted = panels.filter((p) => !p.excluded); const of = (s: PanelState) => counted.filter((p) => p.state === s).length;
    return {
      panels: counted, documented: of('DONE'), progress: of('PROGRESS'), none: of('NONE'), total: counted.length, percent: counted.length ? Math.floor(counted.reduce((n, p) => n + p.percent, 0) / counted.length) : 0,
      guides: published, topics: counted.reduce((n, p) => n + p.topics, 0), drafts, openRequests: open, newRequests: late, updates,
    };
  }

  async setPanel(actor: Actor, key: string, b: Body) {
    const def = allPanels().find((p) => p.key === key); if (!def) throw new NotFoundException(tr('site:theDashboardDoesNotExist'));
    const data = { ...(typeof b.excluded === 'boolean' ? { isExcluded: b.excluded } : {}), ...(b.reviewed === true ? { reviewedPages: [...pagesOf(def).keys()] } : {}) };
    return this.prisma.$transaction(async (tx) => { await tx.helpPanel.upsert({ where: { key }, update: data, create: { key, ...data } }); await this.audit(tx, 'HELP_PANEL_UPDATED', 'HelpPanel', key, actor.id, { name: def.label }); return { ok: true }; });
  }

  async options() {
    const [categories, roles] = await Promise.all([this.prisma.helpCategory.findMany({ orderBy: [{ sortOrder: 'asc' }, { nameAr: 'asc' }] }), this.prisma.jobRole.findMany({ where: { isActive: true }, orderBy: { nameAr: 'asc' }, select: { code: true, nameAr: true } })]);
    // i18n-data: عنوان مقترح يُحفظ مع الدليل، فيبقى بالعربية.
    return { panels: allPanels().map((p) => ({ key: p.key, label: p.label, guideTitle: `دليل ${p.label}` })), categories, roles };
  }

  async guides() {
    const labels = new Map(allPanels().map((p) => [p.key, p.label]));
    const rows = await this.prisma.helpGuide.findMany({ include: { category: { select: { nameAr: true } }, topics: { select: { id: true, title: true, videoUrl: true, mediaIds: true, updatedAt: true }, orderBy: { sortOrder: 'asc' } } }, orderBy: { updatedAt: 'desc' } });
    return rows.map((g) => ({ ...g, panelLabel: labels.get(g.panelKey) ?? 'لوحة محذوفة' }));
  }
  async guide(id: string) {
    const g = await this.prisma.helpGuide.findUnique({ where: { id }, include: { topics: { orderBy: { sortOrder: 'asc' } }, versions: { orderBy: { version: 'desc' }, select: { id: true, version: true, note: true, publishedByName: true, createdAt: true } } } });
    if (!g) throw new NotFoundException(tr('site:theGuideDoesNotExist'));
    return { ...g, panelLabel: allPanels().find((p) => p.key === g.panelKey)?.label ?? 'لوحة محذوفة' };
  }

  private async guideData(b: Body) {
    const panelKey = need(b.panelKey, 'اللوحة', 100); if (!allPanels().some((p) => p.key === panelKey)) throw new BadRequestException(tr('site:theDashboardDoesNotExist'));
    const categoryId = text(b.categoryId, 100); if (categoryId && !(await this.prisma.helpCategory.findUnique({ where: { id: categoryId } }))) throw new BadRequestException(tr('common:theCategoryDoesNotExist'));
    const audience = list(b.audience, 60); if (audience.length && (await this.prisma.jobRole.count({ where: { code: { in: audience } } })) !== audience.length) throw new BadRequestException(tr('site:oneOfTheSelectedRolesDoesNot'));
    return { panelKey, categoryId, audience, title: need(b.title, 'عنوان الدليل', 150), summary: text(b.summary, 400) ?? '' };
  }
  async createGuide(actor: Actor, b: Body) {
    const data = await this.guideData(b); const updatedByName = await this.nameOf(actor.id);
    return this.prisma.$transaction(async (tx) => { const g = await tx.helpGuide.create({ data: { ...data, updatedByName } }); await this.audit(tx, 'HELP_GUIDE_CREATED', 'HelpGuide', g.id, actor.id, { title: g.title }); return { id: g.id }; });
  }
  async updateGuide(actor: Actor, id: string, b: Body) {
    const g = await this.guide(id); const data = await this.guideData(b); const updatedByName = await this.nameOf(actor.id);
    // العنوان والوصف محتوى ينتظر النشر، أما اللوحة والتصنيف ومن يراه فتسري فوراً.
    const hasChanges = g.hasChanges || data.title !== g.title || data.summary !== g.summary;
    return this.prisma.$transaction(async (tx) => { await tx.helpGuide.update({ where: { id }, data: { ...data, hasChanges, updatedByName } }); await this.audit(tx, 'HELP_GUIDE_UPDATED', 'HelpGuide', id, actor.id, { title: data.title }); return { ok: true }; });
  }
  async removeGuide(actor: Actor, id: string) {
    const g = await this.guide(id); if (g.version > 0) throw new BadRequestException(tr('site:theGuideWasPublishedEarlierSoIt'));
    return this.prisma.$transaction(async (tx) => { await tx.helpGuide.delete({ where: { id } }); await this.audit(tx, 'HELP_GUIDE_DELETED', 'HelpGuide', id, actor.id, { title: g.title }); return { ok: true }; });
  }

  private async topicData(b: Body) {
    const videoUrl = text(b.videoUrl, 300); if (videoUrl && !YOUTUBE.test(videoUrl)) throw new BadRequestException(tr('site:theVideoLinkMustBeFromYoutube'));
    const mediaIds = list(b.mediaIds, 12); if (mediaIds.length && (await this.prisma.helpMedia.count({ where: { id: { in: mediaIds } } })) !== mediaIds.length) throw new BadRequestException(tr('site:oneOfTheImagesDoesNotExist'));
    return { title: need(b.title, 'عنوان الموضوع', 150), body: text(b.body, 8000) ?? '', videoUrl, mediaIds };
  }
  private touch(tx: Tx, guideId: string, updatedByName: string) { return tx.helpGuide.update({ where: { id: guideId }, data: { hasChanges: true, updatedByName } }); }
  async saveTopic(actor: Actor, guideId: string, topicId: string | null, b: Body) {
    const g = await this.guide(guideId); const data = await this.topicData(b); const by = await this.nameOf(actor.id);
    if (topicId && !g.topics.some((t) => t.id === topicId)) throw new NotFoundException(tr('site:theTopicDoesNotExist'));
    if (!topicId && g.topics.length >= 60) throw new BadRequestException(tr('site:theGuideHasReachedTheMaximumNumber'));
    return this.prisma.$transaction(async (tx) => {
      const t = topicId ? await tx.helpTopic.update({ where: { id: topicId }, data }) : await tx.helpTopic.create({ data: { ...data, guideId, sortOrder: Math.max(-1, ...g.topics.map((x) => x.sortOrder)) + 1 } });
      await this.touch(tx, guideId, by); await this.audit(tx, topicId ? 'HELP_TOPIC_UPDATED' : 'HELP_TOPIC_CREATED', 'HelpTopic', t.id, actor.id, { title: `${t.title} (${g.title})` }); return { id: t.id };
    });
  }
  async removeTopic(actor: Actor, guideId: string, topicId: string) {
    const g = await this.guide(guideId); const t = g.topics.find((x) => x.id === topicId); if (!t) throw new NotFoundException(tr('site:theTopicDoesNotExist')); const by = await this.nameOf(actor.id);
    return this.prisma.$transaction(async (tx) => { await tx.helpTopic.delete({ where: { id: topicId } }); await this.touch(tx, guideId, by); await this.audit(tx, 'HELP_TOPIC_DELETED', 'HelpTopic', topicId, actor.id, { title: `${t.title} (${g.title})` }); return { ok: true }; });
  }
  async orderTopics(actor: Actor, guideId: string, b: Body) {
    const g = await this.guide(guideId); const ids = list(b.ids, 100); const by = await this.nameOf(actor.id);
    if (ids.length !== g.topics.length || g.topics.some((t) => !ids.includes(t.id))) throw new BadRequestException(tr('site:theTopicsHaveChangedRefreshThePage'));
    return this.prisma.$transaction(async (tx) => { for (const [i, id] of ids.entries()) await tx.helpTopic.update({ where: { id }, data: { sortOrder: i } }); await this.touch(tx, guideId, by); return { ok: true }; });
  }

  async publish(actor: Actor, id: string, b: Body) {
    const g = await this.guide(id); if (!g.topics.length) throw new BadRequestException(tr('site:addAtLeastOneTopicBeforePublishing'));
    if (g.status === 'PUBLISHED' && !g.hasChanges) throw new BadRequestException(tr('site:thereAreNoNewChangesToPublish'));
    const by = await this.nameOf(actor.id); const version = Math.max(0, ...g.versions.map((v) => v.version)) + 1; const def = allPanels().find((p) => p.key === g.panelKey);
    const snapshot: Snapshot = { title: g.title, summary: g.summary, topics: g.topics.map(shot) };
    return this.prisma.$transaction(async (tx) => {
      await tx.helpGuideVersion.create({ data: { guideId: id, version, note: text(b.note, 300) ?? '', snapshot: snapshot as unknown as Prisma.InputJsonValue, publishedByName: by } });
      await tx.helpGuide.update({ where: { id }, data: { status: 'PUBLISHED', version, hasChanges: false, publishedAt: new Date(), updatedByName: by } });
      if (def) { const reviewedPages = [...pagesOf(def).keys()]; await tx.helpPanel.upsert({ where: { key: def.key }, update: { reviewedPages }, create: { key: def.key, reviewedPages } }); }
      await this.audit(tx, 'HELP_GUIDE_PUBLISHED', 'HelpGuide', id, actor.id, { title: g.title }); return { version };
    });
  }
  async archive(actor: Actor, id: string, on: boolean) {
    const g = await this.guide(id); const status = on ? 'ARCHIVED' : g.version > 0 ? 'PUBLISHED' : 'DRAFT';
    return this.prisma.$transaction(async (tx) => { await tx.helpGuide.update({ where: { id }, data: { status } }); await this.audit(tx, on ? 'HELP_GUIDE_ARCHIVED' : 'HELP_GUIDE_RESTORED', 'HelpGuide', id, actor.id, { title: g.title }); return { status }; });
  }

  async versions() {
    const rows = await this.prisma.helpGuideVersion.findMany({ orderBy: { createdAt: 'desc' }, take: 200, select: { id: true, version: true, note: true, publishedByName: true, createdAt: true, guide: { select: { id: true, title: true, version: true, status: true } } } });
    return rows.map(({ guide, ...v }) => ({ ...v, guideId: guide.id, guideTitle: guide.title, current: guide.status === 'PUBLISHED' && guide.version === v.version }));
  }
  async version(id: string) { const v = await this.prisma.helpGuideVersion.findUnique({ where: { id } }); if (!v) throw new NotFoundException(tr('site:theVersionDoesNotExist')); return v; }
  // استعادة إصدار: يعود محتواه مسودةً للمراجعة، ولا يتغير ما يراه المستخدمون حتى النشر.
  async restore(actor: Actor, id: string) {
    const v = await this.version(id); const s = v.snapshot as unknown as Snapshot; const by = await this.nameOf(actor.id);
    return this.prisma.$transaction(async (tx) => {
      await tx.helpTopic.deleteMany({ where: { guideId: v.guideId } });
      await tx.helpTopic.createMany({ data: s.topics.map((t, i) => ({ ...shot(t), guideId: v.guideId, sortOrder: i })) });
      await tx.helpGuide.update({ where: { id: v.guideId }, data: { title: s.title, summary: s.summary, hasChanges: true, updatedByName: by } });
      await this.audit(tx, 'HELP_VERSION_RESTORED', 'HelpGuide', v.guideId, actor.id, { title: `${s.title} (الإصدار ${v.version})` }); return { guideId: v.guideId };
    });
  }

  async saveCategory(actor: Actor, id: string | null, b: Body) {
    const nameAr = need(b.nameAr, 'اسم التصنيف', 80); const sortOrder = Math.min(999, Math.max(0, Math.trunc(Number(b.sortOrder) || 0)));
    if (await this.prisma.helpCategory.findFirst({ where: { nameAr, ...(id ? { id: { not: id } } : {}) } })) throw new BadRequestException(tr('site:thereIsACategoryWithThisName'));
    if (id && !(await this.prisma.helpCategory.findUnique({ where: { id } }))) throw new NotFoundException(tr('common:theCategoryDoesNotExist'));
    return this.prisma.$transaction(async (tx) => { const c = id ? await tx.helpCategory.update({ where: { id }, data: { nameAr, sortOrder } }) : await tx.helpCategory.create({ data: { nameAr, sortOrder } }); await this.audit(tx, id ? 'HELP_CATEGORY_UPDATED' : 'HELP_CATEGORY_CREATED', 'HelpCategory', c.id, actor.id, { name: nameAr }); return { id: c.id }; });
  }
  async removeCategory(actor: Actor, id: string) {
    const c = await this.prisma.helpCategory.findUnique({ where: { id }, include: { _count: { select: { guides: true } } } }); if (!c) throw new NotFoundException(tr('common:theCategoryDoesNotExist'));
    if (c._count.guides) throw new BadRequestException(tr('site:guidesInThisCategoryGuidesMoveThem', { guides: c._count.guides }));
    return this.prisma.$transaction(async (tx) => { await tx.helpCategory.delete({ where: { id } }); await this.audit(tx, 'HELP_CATEGORY_DELETED', 'HelpCategory', id, actor.id, { name: c.nameAr }); return { ok: true }; });
  }

  async mediaList() {
    const [rows, topics] = await Promise.all([this.prisma.helpMedia.findMany({ orderBy: { createdAt: 'desc' }, take: 300, select: { id: true, fileName: true, mimeType: true, sizeBytes: true, uploadedByName: true, createdAt: true } }), this.prisma.helpTopic.findMany({ where: { mediaIds: { isEmpty: false } }, select: { title: true, mediaIds: true, guide: { select: { title: true } } } })]);
    return rows.map((m) => ({ ...m, usedIn: topics.filter((t) => t.mediaIds.includes(m.id)).map((t) => `${t.guide.title}: ${t.title}`) }));
  }
  async upload(actor: Actor, f: UploadedBinary | undefined) {
    if (!f?.buffer?.length) throw new BadRequestException(tr('site:chooseAnImage')); if (f.buffer.length > MAX_IMAGE) throw new BadRequestException(tr('site:theImageIsLargerThan5Mb'));
    const type = detectMedia(f.buffer); if (!type || !type.mime.startsWith('image/')) throw new BadRequestException(tr('site:fileTypeNotAllowedJpgPngOr'));
    const by = await this.nameOf(actor.id);
    return this.prisma.$transaction(async (tx) => { const m = await tx.helpMedia.create({ data: { fileName: arabicName(f.originalname), mimeType: type.mime, sizeBytes: f.buffer.length, data: new Uint8Array(f.buffer), uploadedByName: by }, select: { id: true, fileName: true } }); await this.audit(tx, 'HELP_MEDIA_UPLOADED', 'HelpMedia', m.id, actor.id, { name: m.fileName }); return m; });
  }
  async removeMedia(actor: Actor, id: string) {
    const m = await this.prisma.helpMedia.findUnique({ where: { id }, select: { fileName: true } }); if (!m) throw new NotFoundException(tr('site:theImageDoesNotExist'));
    if (await this.prisma.helpTopic.count({ where: { mediaIds: { has: id } } })) throw new BadRequestException(tr('site:theImageIsUsedInATopic'));
    const [old] = await this.prisma.$queryRaw<Array<{ n: number }>>`SELECT count(*)::int AS n FROM "HelpGuideVersion" WHERE strpos("snapshot"::text, ${id}) > 0`;
    if (old.n) throw new BadRequestException(tr('site:theImageIsPartOfASaved'));
    return this.prisma.$transaction(async (tx) => { await tx.helpMedia.delete({ where: { id } }); await this.audit(tx, 'HELP_MEDIA_DELETED', 'HelpMedia', id, actor.id, { name: m.fileName }); return { ok: true }; });
  }

  async requests() {
    const labels = new Map(allPanels().map((p) => [p.key, p.label]));
    const rows = await this.prisma.helpUpdateRequest.findMany({ orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], take: 300, include: { guide: { select: { title: true } } } });
    return rows.map(({ guide, createdById: _c, ...r }) => { void _c; return { ...r, guideTitle: guide?.title ?? null, panelLabel: labels.get(r.panelKey) ?? 'لوحة' }; });
  }
  async handle(actor: Actor, id: string, b: Body) {
    const r = await this.prisma.helpUpdateRequest.findUnique({ where: { id }, include: { guide: { select: { title: true } } } }); if (!r) throw new NotFoundException(tr('common:theRequestDoesNotExist'));
    const status = b.status; if (status !== 'IN_PROGRESS' && status !== 'DONE' && status !== 'REJECTED') throw new BadRequestException(tr('common:theStatusIsNotValid'));
    const reply = text(b.reply, 1000); if (status === 'REJECTED' && !reply) throw new BadRequestException(tr('site:enterTheReasonForNotCarryingIt'));
    const by = await this.nameOf(actor.id); const title = r.guide?.title ?? 'دليل الاستخدام';
    await this.prisma.$transaction(async (tx) => { await tx.helpUpdateRequest.update({ where: { id }, data: { status, reply, handledByName: by, handledAt: new Date() } }); await this.audit(tx, 'HELP_REQUEST_HANDLED', 'HelpUpdateRequest', id, actor.id, { title }); });
    if (r.createdById !== actor.id) await notifyAfter(this.prisma, [r.createdById], { kind: 'HELP_REQUEST', title: { IN_PROGRESS: trLater('site:workHasStartedOnYourGuideUpdate'), DONE: trLater('site:yourGuideUpdateRequestHasBeenCarried'), REJECTED: trLater('site:yourGuideUpdateRequestHasBeenAnswered') }[status], body: `${title}${reply ? `: ${reply.slice(0, 150)}` : ''}`, link: '/guide?view=requests' });
    return { ok: true };
  }
}
