import { HELP_PERMS } from './helpApi';

// أقسام مركز التوثيق: تظهر في القائمة الجانبية وتُعرض بصفحة /help-center?tab=<قسم>.
export const HELP_PATH = '/help-center';
export const HELP_SECTIONS: Array<{ id: string; label: string; perms: string[] }> = [
  { id: 'guides', label: 'الأدلة', perms: [HELP_PERMS.edit] },
  { id: 'categories', label: 'تصنيفات الأدلة', perms: [HELP_PERMS.edit] },
  { id: 'topics', label: 'الموضوعات والشروحات', perms: [HELP_PERMS.edit] },
  { id: 'media', label: 'الصور والمرفقات', perms: [HELP_PERMS.edit] },
  { id: 'panels', label: 'اللوحات والوحدات', perms: [HELP_PERMS.edit] },
  { id: 'requests', label: 'طلبات التحديث', perms: [HELP_PERMS.requests] },
  { id: 'versions', label: 'سجل الإصدارات', perms: [HELP_PERMS.edit, HELP_PERMS.publish] },
];
export const helpSectionsFor = (perms: Set<string> | null) => HELP_SECTIONS.filter((s) => s.perms.some((p) => perms?.has(p)));
