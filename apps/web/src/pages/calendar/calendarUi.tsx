import type { ReactNode } from 'react';
import { Box, Chip } from '@mui/material';
import { Panel } from '../../components/dashboard/DashboardKit';
import type { TermStatus } from '../../api/calendar';
import { TONES } from '../../theme/theme';

// ألوان حالات الفصل: الرمادي للتحضير، الأزرق للتشغيل، الذهبي للامتحانات والرصد، الأخضر للإغلاق، الكحلي للأرشيف.
const STATUS_TONE: Record<TermStatus, { bg: string; fg: string }> = {
  DRAFT: { bg: '#EEF1F4', fg: '#5B6B7B' },
  PREPARING: { bg: '#EEF1F4', fg: '#3E5163' },
  READY: { bg: TONES.blue.soft, fg: TONES.blue.main },
  OPEN: { bg: TONES.blue.soft, fg: TONES.blue.main },
  EXAMS: { bg: TONES.gold.soft, fg: TONES.gold.main },
  GRADING: { bg: TONES.gold.soft, fg: TONES.gold.main },
  CLOSED: { bg: TONES.green.soft, fg: TONES.green.main },
  ARCHIVED: { bg: TONES.navy.soft, fg: TONES.navy.main },
};

export function StatusChip({ status, label }: { status: TermStatus; label: string }) {
  const t = STATUS_TONE[status] ?? STATUS_TONE.DRAFT;
  return <Chip size="small" label={label} sx={{ bgcolor: t.bg, color: t.fg, fontWeight: 700 }} />;
}

// لوحة بنفس شكل لوحات النظام، مع أزرار إجراءات أعلى المحتوى.
export function CalPanel({ title, icon, action, children }: { title: string; icon?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Panel title={title} icon={icon}>
      {action && <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, flexWrap: 'wrap', mb: 2 }}>{action}</Box>}
      {children}
    </Panel>
  );
}
