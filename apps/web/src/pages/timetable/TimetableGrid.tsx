import { tr } from './i18n';
import { Box, Chip, Paper, Typography } from '@mui/material';
import AccessTimeRoundedIcon from '@mui/icons-material/AccessTimeRounded';
import MeetingRoomRoundedIcon from '@mui/icons-material/MeetingRoomRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import { TONES, universityColors } from '../../theme/theme';
import type { TimetableEntry } from '../../api/timetable';

const DAY_ORDER = [tr('saturday'), tr('sunday'), tr('monday'), tr('tuesday'), tr('wednesday'), tr('thursday'), tr('friday')];
const YEAR = ['', tr('n1'), tr('n2'), tr('n3'), tr('n4'), tr('n5')];

// عرض أسبوعي: بطاقة لكل يوم فيها محاضراته مرتبة بالوقت (تصلح للجوال، والأوقات تختلف بين الأيام).
export default function TimetableGrid({ entries, showGroup }: { entries: TimetableEntry[]; showGroup?: boolean }) {
  const days = DAY_ORDER.filter((day) => entries.some((e) => e.day === day));
  if (!days.length) return <Typography sx={{ color: universityColors.textSecondary, py: 3, textAlign: 'center' }}>{tr('thereAreNoLecturesToShow')}</Typography>;
  return (
    <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' } }}>
      {days.map((day) => (
        <Paper key={day} elevation={0} sx={{ border: `1px solid ${universityColors.border}`, borderRadius: '14px', overflow: 'hidden' }}>
          <Box sx={{ px: 2, py: 1, bgcolor: universityColors.navyDark, color: '#fff', fontWeight: 800, fontSize: 15 }}>{day}</Box>
          <Box>
            {entries.filter((e) => e.day === day).sort((a, b) => a.startTime.localeCompare(b.startTime)).map((e) => (
              <Box key={e.id} sx={{ px: 2, py: 1.25, borderTop: `1px solid ${universityColors.border}`, '&:first-of-type': { borderTop: 0 } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <Chip size="small" icon={<AccessTimeRoundedIcon />} label={`${e.startTime} – ${e.endTime}`} sx={{ fontWeight: 700, bgcolor: TONES.blue.soft, color: TONES.blue.main, direction: 'ltr' }} />
                  <Typography sx={{ fontWeight: 800, fontSize: 14.5 }}>{e.courseName}</Typography>
                </Box>
                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mt: 0.5, color: universityColors.textSecondary, fontSize: 12.5 }}>
                  {e.teacherNames.length > 0 && <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><PersonRoundedIcon sx={{ fontSize: 16 }} />{e.teacherNames.join(' / ')}</Box>}
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><MeetingRoomRoundedIcon sx={{ fontSize: 16 }} />{e.roomName ?? tr('roomNotSet')}</Box>
                  {showGroup && <Box>{tr('year', { groupLabel: e.groupLabel, v1: YEAR[e.yearLevel] ?? e.yearLevel, v2: e.track ? ` (${e.track})` : '' })}</Box>}
                </Box>
              </Box>
            ))}
          </Box>
        </Paper>
      ))}
    </Box>
  );
}
