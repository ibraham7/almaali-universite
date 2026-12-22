import { Box, Button, Chip, IconButton, Stack, TextField, Typography } from '@mui/material';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import type { TimeRange } from '../../api/scheduling';

const DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];

function DayChips({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>{DAYS.map((d) => <Chip key={d} size="small" label={d} color={value.includes(d) ? 'primary' : 'default'} variant={value.includes(d) ? 'filled' : 'outlined'} onClick={() => onChange(value.includes(d) ? value.filter((x) => x !== d) : [...value, d])} />)}</Box>;
}

function Ranges({ value, onChange }: { value: TimeRange[]; onChange: (v: TimeRange[]) => void }) {
  return (
    <Stack spacing={1}>
      {value.map((r, i) => (
        <Box key={i} sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
          <TextField select size="small" slotProps={{ select: { native: true } }} value={r.day ?? ''} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, day: e.target.value || null } : x)))} sx={{ minWidth: 110 }}>
            <option value="">كل الأيام</option>{DAYS.map((d) => <option key={d} value={d}>{d}</option>)}
          </TextField>
          <TextField size="small" type="time" label="من" value={r.from} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, from: e.target.value } : x)))} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField size="small" type="time" label="إلى" value={r.to} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)))} slotProps={{ inputLabel: { shrink: true } }} />
          <IconButton size="small" onClick={() => onChange(value.filter((_, j) => j !== i))}><DeleteOutlineRoundedIcon fontSize="small" /></IconButton>
        </Box>
      ))}
      <Box><Button size="small" onClick={() => onChange([...value, { day: null, from: '08:00', to: '12:00' }])}>+ إضافة نطاق</Button></Box>
    </Stack>
  );
}

export interface Availability { availableDays: string[]; preferredDays: string[]; availableTimes: TimeRange[]; preferredTimes: TimeRange[]; blockedTimes: TimeRange[] }

// حقول توافر المحاضر: يستعملها مولّد الجداول وصفحة المدرّس.
export default function AvailabilityFields({ value, onChange }: { value: Availability; onChange: (v: Partial<Availability>) => void }) {
  return (
    <>
        <Box><Typography variant="caption">الأيام المتاحة (فارغ = كل الأيام)</Typography><DayChips value={value.availableDays} onChange={(v) => onChange({ availableDays: v })} /></Box>
        <Box><Typography variant="caption">الأيام المفضلة</Typography><DayChips value={value.preferredDays} onChange={(v) => onChange({ preferredDays: v })} /></Box>
        <Box><Typography variant="caption">الأوقات المتاحة فقط (فارغ = كل الدوام)</Typography><Ranges value={value.availableTimes} onChange={(v) => onChange({ availableTimes: v })} /></Box>
        <Box><Typography variant="caption">الأوقات المفضلة</Typography><Ranges value={value.preferredTimes} onChange={(v) => onChange({ preferredTimes: v })} /></Box>
        <Box><Typography variant="caption">أوقات لا يستطيع التدريس فيها</Typography><Ranges value={value.blockedTimes} onChange={(v) => onChange({ blockedTimes: v })} /></Box>
    </>
  );
}
