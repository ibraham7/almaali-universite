import { currentLanguage, tr } from '../i18n/index.js';
import { translateLabel } from '../i18n/display.js';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { ENTRY_KINDS, SETTING_DEFS, SETTINGS_REF } from './site.constants.js';
import type { ContactMessageDto, GraduateUpdateDto } from './dto/site.dto.js';

export interface OrgNode { name: string; role: string; children: OrgNode[] }

const ENTRY_CARD = { id: true, kind: true, category: true, title: true, summary: true, location: true, startsAt: true, endsAt: true, coverMediaId: true, publishedAt: true, galleryIds: true, videos: true } as const;
// نخرج عدد الصور والفيديوهات بدل القوائم في البطاقات
const card = <T extends { galleryIds: string[]; videos: string[] }>(row: T) => { const { galleryIds, videos, ...rest } = row; return { ...rest, imageCount: galleryIds.length, videoCount: videos.length }; };

// أرقام الجامعة المحسوبة: تُقارَن بعناوينها العربية وتُعرض بلغة الزائر.
const AUTO_STATS = ['الطلاب الدارسون', 'الخريجون', 'الكليات', 'الاختصاصات']; // i18n-data
const ARABIC = /[\u0600-\u06FF]/;
type Names = Record<string, string>;

const PUBLIC_SETTING_KEYS = new Set(SETTING_DEFS.map((def) => def.key));

// القراءة العامة للموقع (بلا تسجيل دخول): المنشور فقط، وبالحد الأدنى من الحقول. لا شيء يُخترع: ما ليس له بيانات لا يُرجَع.
@Injectable()
export class SitePublicService {
  constructor(private readonly prisma: PrismaService) {}

  // النص الإنجليزي لعناصر من أي نوع (المعرّفات فريدة). بالعربية لا استعلام، وما لا ترجمة له يبقى كما هو.
  private async english(refIds: string[]) {
    const byRef = new Map<string, Names>();
    if (currentLanguage() === 'en' && refIds.length > 0) {
      const rows = await this.prisma.siteTranslation.findMany({ where: { refId: { in: refIds }, value: { not: '' } }, select: { refId: true, field: true, value: true } });
      for (const row of rows) byRef.set(row.refId, { ...byRef.get(row.refId), [row.field]: row.value });
    }
    // التصنيف قيمة تُستعمل بالتصفية فيبقى كما هو، واسمه الإنجليزي بحقل مستقل.
    return <T extends { id: string }>(row: T): T => {
      const { category, ...text } = byRef.get(row.id) ?? {};
      return { ...row, ...Object.fromEntries(Object.entries(text).filter(([field]) => field in row)), ...(category ? { categoryLabel: category } : {}) };
    };
  }

  // أسماء تصنيفات الأخبار بالإنجليزية: من ترجمة عناصر «تصنيف أخبار».
  private async newsCategoryNames(): Promise<Names> {
    if (currentLanguage() !== 'en') return {};
    const rows = await this.prisma.siteContentItem.findMany({ where: { kind: 'NEWS_CATEGORY' }, select: { id: true, title: true } });
    const show = await this.english(rows.map((row) => row.id));
    return Object.fromEntries(rows.map((row) => [row.title, show(row).title]).filter(([from, to]) => from !== to));
  }

  private withCategory = (names: Names) => <T extends { category: string }>(row: T): T => (names[row.category] ? { ...row, categoryLabel: names[row.category] } : row);

  // بحث الزائر بالإنجليزية يطال النص الإنجليزي أيضاً.
  private async matching(entity: string, fields: string[], term: string) {
    if (currentLanguage() !== 'en') return [];
    const rows = await this.prisma.siteTranslation.findMany({ where: { entity, field: { in: fields }, value: { contains: term, mode: 'insensitive' } }, distinct: ['refId'], select: { refId: true }, take: 500 });
    return rows.length ? [{ id: { in: rows.map((row) => row.refId) } }] : [];
  }

  private items(rows: Array<{ kind: string; title: string; text: string; extra: string | null }>, kind: string) {
    return rows.filter((row) => row.kind === kind).map((row) => ({ title: row.title, text: row.text, extra: row.extra }));
  }

  // الهيكل التنظيمي: كل وحدة تشير إلى أعلاها بالحقل الإضافي. ما لا أب له (أو أبوه غير موجود) جذر.
  private orgTree(rows: Array<{ kind: string; id?: string; title: string; text: string; extra: string | null }>) {
    const nodes = rows.filter((row) => row.kind === 'ORG_NODE') as Array<{ id: string; title: string; text: string; extra: string | null }>;
    const byId = new Map<string, OrgNode>(nodes.map((row) => [row.id, { name: row.title, role: row.text, children: [] }]));
    const roots: OrgNode[] = [];
    for (const row of nodes) {
      const parent = row.extra ? byId.get(row.extra) : undefined;
      if (parent) parent.children.push(byId.get(row.id)!); else roots.push(byId.get(row.id)!);
    }
    return roots;
  }

  async content() {
    const [settings, items, testimonials, news, announcements, profiles, colleges, entryCounts, nextEvent, studentCounts] = await Promise.all([
      this.prisma.siteSetting.findMany(),
      this.prisma.siteContentItem.findMany({ where: { status: 'PUBLISHED' }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }], select: { id: true, kind: true, title: true, text: true, extra: true } }),
      this.prisma.siteTestimonial.findMany({ where: { status: 'PUBLISHED' }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }], select: { id: true, text: true, name: true, role: true } }),
      this.prisma.siteNews.findMany({ where: { status: 'PUBLISHED', type: 'NEWS' }, orderBy: { publishedAt: 'desc' }, take: 3, select: { id: true, type: true, title: true, category: true, summary: true, coverMediaId: true, publishedAt: true } }),
      this.prisma.siteNews.findMany({ where: { status: 'PUBLISHED', type: 'ANNOUNCEMENT' }, orderBy: { publishedAt: 'desc' }, take: 5, select: { id: true, type: true, title: true, category: true, summary: true, coverMediaId: true, publishedAt: true } }),
      this.prisma.siteAcademicProfile.findMany(),
      this.prisma.college.findMany({
        where: { isActive: true }, orderBy: { createdAt: 'asc' },
        select: { id: true, nameAr: true, nameEn: true, departments: { where: { isActive: true }, orderBy: { createdAt: 'asc' }, select: { id: true, nameAr: true, nameEn: true, programs: { where: { isActive: true }, orderBy: { createdAt: 'asc' }, select: { id: true, nameAr: true, nameEn: true, level: true } } } } },
      }),
      this.prisma.siteEntry.groupBy({ by: ['kind'], where: { status: 'PUBLISHED' }, _count: { _all: true } }),
      this.prisma.siteEntry.findMany({ where: { status: 'PUBLISHED', kind: 'EVENT', OR: [{ startsAt: { gte: new Date() } }, { endsAt: { gte: new Date() } }] }, orderBy: { startsAt: 'asc' }, take: 3, select: ENTRY_CARD }),
      // أرقام الجامعة تُسحب من النظام الأكاديمي (طلاب دارسون وخريجون)
      this.prisma.student.groupBy({ by: ['status'], where: { status: { in: ['CONTINUING', 'GRADUATED'] } }, _count: { _all: true } }),
    ]);
    const units = colleges.flatMap((college) => [college.id, ...college.departments.flatMap((department) => [department.id, ...department.programs.map((program) => program.id)])]);
    const [show, categoryNames, eventCategories] = await Promise.all([
      this.english([SETTINGS_REF, ...units, ...[...items, ...testimonials, ...news, ...announcements, ...nextEvent].map((row) => row.id)]), this.newsCategoryNames(), this.entryCategoryNames('EVENT'),
    ]);
    const label = this.withCategory(categoryNames);
    const shown = items.map(show);
    // الاسم الإنجليزي من الهيكل الأكاديمي إن أُدخل، وإلا العربي.
    const name = (unit: { nameAr: string; nameEn?: string | null }) => (currentLanguage() === 'en' && unit.nameEn?.trim() && !ARABIC.test(unit.nameEn) ? unit.nameEn.trim() : unit.nameAr);
    const text = (kind: string, refId: string) => show({ id: refId, summary: profile(kind, refId)?.summary ?? '', details: profile(kind, refId)?.details ?? '' });
    const values: Record<string, string> = {};
    for (const row of settings) if (PUBLIC_SETTING_KEYS.has(row.key) && row.value.trim()) values[row.key] = row.value;
    const { id: _ref, ...texts } = show({ ...values, id: SETTINGS_REF });
    const profile = (kind: string, refId: string) => profiles.find((item) => item.kind === kind && item.refId === refId);
    // الكلية لا تظهر إلا بقرار صريح. القسم/البرنامج يظهران تحت كلية ظاهرة إلا إذا أُخفيا صراحة.
    const visibleColleges = colleges
      .filter((college) => profile('COLLEGE', college.id)?.isVisible)
      .sort((a, b) => (profile('COLLEGE', a.id)?.sortOrder ?? 0) - (profile('COLLEGE', b.id)?.sortOrder ?? 0))
      .map((college) => ({
        id: college.id, nameAr: name(college), summary: text('COLLEGE', college.id).summary, details: text('COLLEGE', college.id).details, mediaId: profile('COLLEGE', college.id)?.mediaId ?? null,
        departments: college.departments.filter((department) => profile('DEPARTMENT', department.id)?.isVisible !== false).map((department) => ({
          nameAr: name(department), summary: text('DEPARTMENT', department.id).summary,
          programs: department.programs.filter((program) => profile('PROGRAM', program.id)?.isVisible !== false).map((program) => ({ nameAr: name(program), summary: text('PROGRAM', program.id).summary })),
        })),
      }));
    // أرقام الجامعة: الطلاب الدارسون والخريجون والكليات والاختصاصات (الظاهرة بالموقع) تلقائيًا من النظام، ولا يظهر الرقم الصفري.
    // ما أضافته الإدارة يدويًا من «أرقام الجامعة» (غير هذه الأربعة) يُلحق بها.
    const studentCount = (status: string) => studentCounts.find((row) => row.status === status)?._count._all ?? 0;
    const programCount = visibleColleges.reduce((sum, college) => sum + college.departments.reduce((inner, department) => inner + department.programs.length, 0), 0);
    const autoStats = [
      { title: AUTO_STATS[0], text: '', extra: String(studentCount('CONTINUING')) },
      { title: AUTO_STATS[1], text: '', extra: String(studentCount('GRADUATED')) },
      { title: AUTO_STATS[2], text: '', extra: String(visibleColleges.length) },
      { title: AUTO_STATS[3], text: '', extra: String(programCount) },
    ].filter((stat) => stat.extra !== '0').map((stat) => ({ ...stat, title: currentLanguage() === 'en' ? translateLabel(stat.title) : stat.title }));
    const extraStats = new Set(items.filter((item) => item.kind === 'STAT' && !AUTO_STATS.includes(item.title)).map((item) => item.id));
    return {
      settings: texts,
      stats: [...autoStats, ...this.items(shown.filter((item) => extraStats.has(item.id)), 'STAT')], values: this.items(shown, 'VALUE'), goals: this.items(shown, 'GOAL'), milestones: this.items(shown, 'MILESTONE'),
      admissionSteps: this.items(shown, 'ADMISSION_STEP'), faq: this.items(shown, 'FAQ'), newsCategories: this.items(items, 'NEWS_CATEGORY').map((row) => row.title), ...(Object.keys(categoryNames).length ? { categoryNames } : {}),
      entryCounts: Object.fromEntries(entryCounts.map((row) => [row.kind, row._count._all])), upcomingEvents: nextEvent.map(this.withCategory(eventCategories)).map(show).map(card), orgTree: this.orgTree(shown), quickLinks: this.items(shown, 'QUICK_LINK'),
      colleges: visibleColleges, testimonials: testimonials.map(show).map(({ text: words, name: by, role }) => ({ text: words, name: by, role })), latestNews: news.map(show).map(label), latestAnnouncements: announcements.map(show).map(label),
    };
  }

  // type: خبر أو إعلان. q: بحث بالعنوان والملخص (حد أقصى 80 حرفًا).
  async newsList(page = 1, pageSize = 9, type?: string, q?: string, category?: string) {
    const take = Math.min(Math.max(pageSize, 1), 24);
    const skip = (Math.max(page, 1) - 1) * take;
    const term = q?.trim().slice(0, 80);
    const alsoEnglish = term ? await this.matching('NEWS', ['title', 'summary'], term) : [];
    const where = {
      status: 'PUBLISHED' as const,
      ...(type === 'NEWS' || type === 'ANNOUNCEMENT' ? { type: type as 'NEWS' | 'ANNOUNCEMENT' } : {}),
      ...(category?.trim() ? { category: category.trim().slice(0, 120) } : {}),
      ...(term ? { OR: [{ title: { contains: term, mode: 'insensitive' as const } }, { summary: { contains: term, mode: 'insensitive' as const } }, ...alsoEnglish] } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.siteNews.count({ where }),
      this.prisma.siteNews.findMany({ where, orderBy: { publishedAt: 'desc' }, skip, take, select: { id: true, type: true, title: true, category: true, summary: true, coverMediaId: true, publishedAt: true } }),
    ]);
    const [show, names] = await Promise.all([this.english(rows.map((row) => row.id)), this.newsCategoryNames()]);
    return { total, page: Math.max(page, 1), pageSize: take, items: rows.map(show).map(this.withCategory(names)) };
  }

  async newsOne(id: string) {
    const row = await this.prisma.siteNews.findFirst({ where: { id, status: 'PUBLISHED' }, select: { id: true, type: true, title: true, category: true, summary: true, body: true, coverMediaId: true, publishedAt: true } });
    if (!row) throw new NotFoundException(tr('site:theNewsItemDoesNotExist'));
    const [show, names] = await Promise.all([this.english([row.id]), this.newsCategoryNames()]);
    return this.withCategory(names)(show(row));
  }

  // رسالة من نموذج التواصل: حقل الفخ يجب أن يبقى فارغًا (وإلا نتجاهلها بصمت)، ولا يُحفظ العنوان الخام لصاحبها.
  async submitMessage(dto: ContactMessageDto, ip: string) {
    const name = dto.name.trim();
    const contact = dto.contact.trim();
    const message = dto.message.trim();
    if (!name || !contact || !message) throw new BadRequestException(tr('site:fillInTheNameAContactMethod'));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) && !/^[+\d][\d\s()-]{6,}$/.test(contact)) throw new BadRequestException(tr('site:enterAValidEmailOrPhoneNumber'));
    if (dto.website?.trim()) return { ok: true };
    const secret = process.env.JWT_SECRET ?? 'site';
    await this.prisma.siteContactMessage.create({ data: { name, contact, subject: dto.subject?.trim() ?? '', message, ipHash: createHash('sha256').update(`${secret}:${ip}`).digest('hex') } });
    return { ok: true };
  }

  // تصنيف الفعالية نص حر: اسمه الإنجليزي من أي فعالية بالتصنيف نفسه.
  private async entryCategoryNames(kind: string): Promise<Names> {
    if (currentLanguage() !== 'en') return {};
    const named = await this.prisma.siteTranslation.findMany({ where: { entity: 'ENTRY', field: 'category', value: { not: '' } }, orderBy: { updatedAt: 'asc' }, select: { refId: true, value: true } });
    const rows = named.length ? await this.prisma.siteEntry.findMany({ where: { id: { in: named.map((row) => row.refId) }, kind: kind as 'EVENT', status: 'PUBLISHED', category: { not: '' } }, select: { id: true, category: true } }) : [];
    const value = new Map(named.map((row) => [row.refId, row.value]));
    return Object.fromEntries(rows.map((row) => [row.category, value.get(row.id)!]));
  }

  // قائمة عامة لنوع واحد. الفعاليات: when=upcoming|past (حسب تاريخ البداية)، وغيرها بترتيب الإدخال ثم الأحدث.
  async entriesList(kind: string, page = 1, pageSize = 9, opts: { when?: string; category?: string; q?: string } = {}) {
    if (!(ENTRY_KINDS as readonly string[]).includes(kind)) throw new NotFoundException();
    const take = Math.min(Math.max(pageSize, 1), 24);
    const skip = (Math.max(page, 1) - 1) * take;
    const now = new Date();
    const isEvent = kind === 'EVENT';
    const term = opts.q?.trim().slice(0, 80);
    const and: object[] = [];
    if (isEvent) and.push(opts.when === 'past' ? { startsAt: { lt: now }, NOT: { endsAt: { gte: now } } } : { OR: [{ startsAt: { gte: now } }, { endsAt: { gte: now } }] });
    if (term) and.push({ OR: [...(await this.matching('ENTRY', ['title', 'summary', 'location'], term)), { title: { contains: term, mode: 'insensitive' } }, { summary: { contains: term, mode: 'insensitive' } }, { location: { contains: term, mode: 'insensitive' } }] });
    const base = { kind: kind as 'EVENT', status: 'PUBLISHED' as const };
    const where = { ...base, ...(opts.category?.trim() ? { category: opts.category.trim().slice(0, 120) } : {}), AND: and };
    const orderBy = isEvent ? [{ startsAt: opts.when === 'past' ? ('desc' as const) : ('asc' as const) }] : [{ sortOrder: 'asc' as const }, { publishedAt: 'desc' as const }];
    const [total, rows, cats] = await Promise.all([
      this.prisma.siteEntry.count({ where }),
      this.prisma.siteEntry.findMany({ where, orderBy, skip, take, select: ENTRY_CARD }),
      this.prisma.siteEntry.findMany({ where: { ...base, category: { not: '' } }, distinct: ['category'], select: { category: true }, orderBy: { category: 'asc' }, take: 40 }),
    ]);
    const categories = cats.map((row) => row.category);
    const [show, categoryNames] = await Promise.all([this.english(rows.map((row) => row.id)), this.entryCategoryNames(kind)]);
    return { total, page: Math.max(page, 1), pageSize: take, items: rows.map(this.withCategory(categoryNames)).map(show).map(card), categories, ...(Object.keys(categoryNames).length ? { categoryNames } : {}) };
  }

  async entryOne(id: string) {
    const row = await this.prisma.siteEntry.findFirst({ where: { id, status: 'PUBLISHED' }, select: { id: true, kind: true, category: true, title: true, summary: true, body: true, location: true, startsAt: true, endsAt: true, coverMediaId: true, galleryIds: true, videos: true, publishedAt: true } });
    if (!row) throw new NotFoundException(tr('common:itDoesNotExist'));
    const [show, names] = await Promise.all([this.english([row.id]), this.entryCategoryNames(row.kind)]);
    return show(this.withCategory(names)(row));
  }

  // نموذج تحديث بيانات الخريج: يصل صندوق رسائل الموقع بعنوان ثابت.
  async submitGraduateUpdate(dto: GraduateUpdateDto, ip: string) {
    const lines = [
      dto.graduationYear?.trim() && `سنة التخرج: ${dto.graduationYear.trim()}`,
      dto.program?.trim() && `البرنامج/الاختصاص: ${dto.program.trim()}`,
      dto.workplace?.trim() && `العمل الحالي: ${dto.workplace.trim()}`,
      dto.message?.trim(),
    ].filter(Boolean) as string[];
    return this.submitMessage({ name: dto.name, contact: dto.contact, subject: 'تحديث بيانات خريج', message: lines.join('\n') || 'طلب تحديث بيانات خريج', website: dto.website } as ContactMessageDto, ip);
  }
}
