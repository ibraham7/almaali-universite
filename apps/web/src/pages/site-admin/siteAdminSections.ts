// أقسام لوحة الموقع: تظهر بالقائمة الجانبية (تحت «لوحة الموقع») وتُعرض بصفحة /site-admin?tab=<id>.
export const SITE_ADMIN_SECTIONS = [
  { id: 'settings', label: 'النصوص العامة' },
  { id: 'items', label: 'عناصر المحتوى' },
  { id: 'academic', label: 'الكليات والاختصاصات' },
  { id: 'news', label: 'الأخبار والإعلانات' },
  { id: 'entries', label: 'الفعاليات والبحث والخريجون والحياة الجامعية' },
  { id: 'testimonials', label: 'قالوا عن الجامعة' },
  { id: 'media', label: 'الوسائط' },
  { id: 'messages', label: 'رسائل التواصل' },
] as const;

export type SiteAdminSectionId = (typeof SITE_ADMIN_SECTIONS)[number]['id'];
