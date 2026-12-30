import { tNav } from '../../i18n';
import { HELP_PERMS } from './helpApi';

// أقسام مركز التوثيق: تظهر في القائمة الجانبية وتُعرض بصفحة /help-center?tab=<قسم>.
export const HELP_PATH = '/help-center';
export const HELP_SECTIONS: Array<{ id: string; label: string; perms: string[] }> = [
  { id: 'guides', label: tNav('guides'), perms: [HELP_PERMS.edit] },
  { id: 'categories', label: tNav('guideCategories'), perms: [HELP_PERMS.edit] },
  { id: 'topics', label: tNav('topicsAndExplanations'), perms: [HELP_PERMS.edit] },
  { id: 'media', label: tNav('imagesAndAttachments'), perms: [HELP_PERMS.edit] },
  { id: 'panels', label: tNav('dashboardsAndUnits'), perms: [HELP_PERMS.edit] },
  { id: 'requests', label: tNav('updateRequests'), perms: [HELP_PERMS.requests] },
  { id: 'versions', label: tNav('versionHistory'), perms: [HELP_PERMS.edit, HELP_PERMS.publish] },
];
export const helpSectionsFor = (perms: Set<string> | null) => HELP_SECTIONS.filter((s) => s.perms.some((p) => perms?.has(p)));
