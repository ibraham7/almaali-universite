import { tr } from './i18n';
import { Chip } from '@mui/material';
import { TONES } from '../../theme/theme';
import { SHEET_STATUS_LABELS, type SheetStatus } from '../../api/exams';

const statusTone = (s: SheetStatus | null) => {
  if (s === 'PUBLISHED') return TONES.green;
  if (s === 'RETURNED') return TONES.red;
  if (s === 'SUBMITTED' || s === 'DEPT_APPROVED' || s === 'DEAN_APPROVED' || s === 'FINAL_APPROVED') return TONES.gold;
  return TONES.navy;
};

export function StatusChip({ status }: { status: SheetStatus | null }) {
  const t = statusTone(status);
  return <Chip size="small" label={status ? SHEET_STATUS_LABELS[status] : tr('notCreated')} sx={{ fontWeight: 700, bgcolor: t.soft, color: t.main }} />;
}
