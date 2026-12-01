// هيكل لوحة الموقع: أقسام رئيسية لكل منها أقسام فرعية. يظهر بالقائمة الجانبية (تحت «لوحة الموقع») ويُعرض بصفحة
// /site-admin?tab=<قسم>&sub=<فرعي>. أقسام «إدارة المحتوى» الثلاثة الأولى تُجمع تحت عنوان واحد.
export interface SiteAdminSub { id: string; label: string }
export interface SiteAdminSection { id: string; label: string; group?: 'content'; subs: SiteAdminSub[] }

export const SITE_ADMIN_GROUP_LABEL = 'إدارة المحتوى';

export const SITE_ADMIN_SECTIONS: SiteAdminSection[] = [
  {
    id: 'settings', label: 'النصوص العامة', group: 'content',
    subs: [{ id: 'ui', label: 'نصوص الواجهة العامة' }, { id: 'footer', label: 'نصوص التذييل والترويسة' }, { id: 'shared', label: 'النصوص المشتركة بين الصفحات' }],
  },
  {
    id: 'items', label: 'عناصر المحتوى', group: 'content',
    subs: [
      { id: 'stat', label: 'أرقام الجامعة' }, { id: 'value', label: 'القيم' }, { id: 'goal', label: 'الأهداف' }, { id: 'milestone', label: 'نشأة الجامعة وتطورها (المراحل)' },
      { id: 'step', label: 'خطوات التقديم' }, { id: 'faq', label: 'الأسئلة الشائعة' }, { id: 'newsCategory', label: 'تصنيفات الأخبار' }, { id: 'org', label: 'الهيكل التنظيمي' }, { id: 'quick', label: 'الروابط السريعة (الرئيسية)' },
    ],
  },
  { id: 'academic', label: 'الكليات والاختصاصات', group: 'content', subs: [{ id: 'colleges', label: 'الكليات' }, { id: 'departments', label: 'الأقسام العلمية' }, { id: 'programs', label: 'الاختصاصات' }] },
  { id: 'news', label: 'الأخبار والإعلانات', subs: [{ id: 'news', label: 'الأخبار' }, { id: 'announcements', label: 'الإعلانات' }, { id: 'categories', label: 'إدارة تصنيفات الأخبار' }] },
  { id: 'events', label: 'الفعاليات والأنشطة الجامعية', subs: [{ id: 'events', label: 'الفعاليات' }, { id: 'activities', label: 'الأنشطة الجامعية' }, { id: 'conferences', label: 'المؤتمرات والندوات' }] },
  { id: 'research', label: 'البحث العلمي', subs: [{ id: 'research', label: 'الأبحاث العلمية' }, { id: 'conferences', label: 'المؤتمرات العلمية' }, { id: 'initiatives', label: 'المبادرات البحثية' }] },
  { id: 'graduates', label: 'الخريجون', subs: [{ id: 'content', label: 'محتوى قسم الخريجين' }, { id: 'stories', label: 'قصص وتجارب الخريجين' }] },
  { id: 'campus', label: 'الحياة الجامعية', subs: [{ id: 'student', label: 'الأنشطة الطلابية' }, { id: 'services', label: 'الخدمات والمرافق الجامعية' }, { id: 'community', label: 'المبادرات والأنشطة المجتمعية' }] },
  { id: 'testimonials', label: 'قالوا عن الجامعة', subs: [{ id: 'add', label: 'إضافة شهادة أو اقتباس' }, { id: 'edit', label: 'تعديل الشهادات' }, { id: 'publish', label: 'نشر وإخفاء الشهادات' }] },
  { id: 'media', label: 'الوسائط', subs: [{ id: 'images', label: 'الصور' }, { id: 'files', label: 'ملفات الموقع' }, { id: 'used', label: 'إدارة الوسائط المستخدمة في الصفحات' }] },
  { id: 'messages', label: 'رسائل التواصل', subs: [{ id: 'inbox', label: 'الرسائل الواردة' }, { id: 'details', label: 'عرض تفاصيل الرسالة' }, { id: 'status', label: 'حالة الرسالة (جديدة، مقروءة، تمت المعالجة)' }] },
];

// القسم والفرعي الحاليان من عنوان الصفحة (أول قسم وأول فرعي افتراضيًا).
export function resolveSiteAdminPath(tab: string | null, sub: string | null) {
  const section = SITE_ADMIN_SECTIONS.find((item) => item.id === tab) ?? SITE_ADMIN_SECTIONS[0];
  const subItem = section.subs.find((item) => item.id === sub) ?? section.subs[0];
  return { section, sub: subItem };
}
