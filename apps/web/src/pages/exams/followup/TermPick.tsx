import { tTerm } from '../../../i18n';
import { tr } from '../i18n';
import { Pick } from '../../hr-admin/HrKit';
import type { Term } from './followupApi';

// العام الدراسي ثم الفصل. whole: يسمح باختيار العام كاملاً (للتقارير).
export default function TermPick({ terms, year, termId, onChange, whole }: { terms: Term[]; year: string; termId: string; onChange: (year: string, termId: string) => void; whole?: boolean }) {
  const inYear = terms.filter((t) => t.yearLabel === year);
  return (
    <>
      <Pick label={tr('academicYear2')} all={null} width={150} value={year} onChange={(y) => onChange(y, whole && !termId ? '' : terms.find((t) => t.yearLabel === y)?.id ?? '')} options={[...new Set(terms.map((t) => t.yearLabel))].map((y) => [y, y])} />
      <Pick label={tr('semester')} all={whole ? tr('allSemestersOfTheYear') : null} width={210} value={termId} onChange={(t) => onChange(year, t)} options={inYear.map((t) => [t.id, `${tTerm(t.label)}${t.current ? ` ${tr('current')}` : ''}`])} />
    </>
  );
}
