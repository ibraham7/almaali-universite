import type { PlanCategory } from '../../api/studyPlan';

// لون ثابت لكل نوع متطلب في كل شاشات الخطة وأوراقها وملف Excel: الجامعة أحمر، الكلية أصفر، التخصص أخضر.
// fill خلفية فاتحة، ink لون النص عليها (تباين 6:1 فأكثر)، main للأشرطة والحدود.
export const CATEGORY_COLOR: Record<PlanCategory | 'UNSPECIFIED', { fill: string; ink: string; main: string }> = {
  UNIVERSITY: { fill: '#F6D3D6', ink: '#8A2531', main: '#C84D57' },
  COLLEGE: { fill: '#F9E6B3', ink: '#694A10', main: '#D5AA55' },
  PROGRAM: { fill: '#CDE8D9', ink: '#1C5A3D', main: '#2E8A5F' },
  UNSPECIFIED: { fill: '#ECEFF2', ink: '#4A5A67', main: '#94A3AF' },
};
export const REQUIREMENT_COLOR: Record<string, { fill: string; ink: string }> = {
  MANDATORY: { fill: '#D9E6F3', ink: '#073763' },
  ELECTIVE: { fill: '#FFFFFF', ink: '#4A5A67' },
};
