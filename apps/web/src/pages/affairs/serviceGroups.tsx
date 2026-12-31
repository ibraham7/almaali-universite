import { ListSubheader, MenuItem } from '@mui/material';
import { tTerm } from '../../i18n';
import type { ServiceGroup } from '../../api/affairs';
import { tr } from './i18n';

export const SERVICE_GROUP_LABEL: Record<ServiceGroup, string> = {
  PLEDGES: tr('groupPledges'), ENROLLMENT: tr('groupEnrollment'), DATA_CONTACT: tr('groupDataContact'), ACADEMIC_DOCS: tr('groupAcademicDocs'),
};
const ORDER = [...Object.keys(SERVICE_GROUP_LABEL), null] as Array<ServiceGroup | null>;
type Item = { id: string; nameAr: string; group: ServiceGroup | null };

// الخدمات مجموعةً مجموعة بالترتيب المعتمد، وما لم يُصنّف في الآخر. المجموعة الفارغة لا تظهر.
export const groupServices = <T extends Item>(services: T[]) => ORDER
  .map((group) => ({ key: group ?? 'NONE', label: group ? SERVICE_GROUP_LABEL[group] : tr('groupNone'), items: services.filter((s) => (s.group ?? null) === group) }))
  .filter((g) => g.items.length > 0);

// خيارات قائمة منسدلة مع عنوان كل مجموعة. دالة لا مكوّن: القائمة المنسدلة تحتاج الخيارات أبناءً مباشرين لها.
export const serviceOptions = (services: Item[]) => groupServices(services).flatMap((g) => [
  <ListSubheader key={g.key} sx={{ lineHeight: '34px', fontWeight: 800, color: 'primary.main', bgcolor: 'background.paper' }}>{g.label}</ListSubheader>,
  ...g.items.map((s) => <MenuItem key={s.id} value={s.id} sx={{ paddingInlineStart: 3.5 }}>{tTerm(s.nameAr)}</MenuItem>),
]);
