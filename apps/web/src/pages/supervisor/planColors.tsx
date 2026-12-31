import { tr } from './i18n';
import { CATEGORY_COLOR, REQUIREMENT_COLOR } from './planPalette';
import { Chip } from '@mui/material';
import { PLAN_CATEGORY_LABEL, type PlanCategory } from '../../api/studyPlan';

export function CategoryChip({ category }: { category: PlanCategory | null }) {
  if (!category) return <Chip size="small" color="warning" label={tr('notSpecified')} />;
  const color = CATEGORY_COLOR[category];
  return <Chip size="small" label={PLAN_CATEGORY_LABEL[category]} sx={{ bgcolor: color.fill, color: color.ink, fontWeight: 700 }} />;
}

export function RequirementChip({ requirement }: { requirement: string }) {
  const color = REQUIREMENT_COLOR[requirement] ?? REQUIREMENT_COLOR.ELECTIVE;
  return <Chip size="small" label={requirement === 'MANDATORY' ? tr('mandatory') : tr('elective')} sx={{ bgcolor: color.fill, color: color.ink, fontWeight: 600, border: '1px solid', borderColor: requirement === 'MANDATORY' ? 'transparent' : 'divider' }} />;
}
