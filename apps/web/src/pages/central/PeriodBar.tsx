import { tr } from './i18n';
import { MenuItem, Paper, TextField, Typography } from '@mui/material';
import { universityColors as C } from '../../theme/theme';
import { PRESETS, span, today, type PeriodState } from './centralPeriod';

export default function PeriodBar({ s, compare = true }: { s: PeriodState; compare?: boolean }) {
  const t = today(); const invalid = s.id === 'custom' && !s.now;
  return (
    <Paper elevation={0} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.25, p: 1.5, mb: 2, borderRadius: '14px', border: `1px solid ${C.border}`, '& .MuiTextField-root': { minWidth: { xs: 'calc(50% - 8px)', sm: 170 } } }}>
      <TextField select size="small" label={tr('period')} value={s.id} onChange={(e) => s.set({ p: e.target.value })}>
        {PRESETS.map(([id, label]) => <MenuItem key={id} value={id}>{label}</MenuItem>)}
        {s.terms.map((x) => <MenuItem key={x.id} value={x.id}>{x.label}</MenuItem>)}
        {!PRESETS.some(([id]) => id === s.id) && !s.terms.some((x) => x.id === s.id) && <MenuItem value={s.id}>…</MenuItem>}
      </TextField>
      {s.id === 'custom' && <>
        <TextField size="small" type="date" label={tr('from')} value={s.now?.from ?? ''} error={invalid} onChange={(e) => s.set({ from: e.target.value, to: s.now?.to ?? t })} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: t } }} />
        <TextField size="small" type="date" label={tr('to')} value={s.now?.to ?? ''} error={invalid} helperText={invalid ? tr('theEndIsBeforeTheStart') : undefined} onChange={(e) => s.set({ to: e.target.value, from: s.now?.from ?? e.target.value })} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: t } }} />
      </>}
      {compare && s.id !== 'all' && (
        <TextField select size="small" label={tr('compareWith')} value={s.vs} onChange={(e) => s.set({ vs: e.target.value })}>
          <MenuItem value="prev">{tr('thePreviousPeriod')}</MenuItem><MenuItem value="year">{tr('theSamePeriodAYearEarlier')}</MenuItem>
          {s.terms.map((x) => <MenuItem key={x.id} value={x.id}>{x.label}</MenuItem>)}
          {!['prev', 'year', 'none'].includes(s.vs) && !s.terms.some((x) => x.id === s.vs) && <MenuItem value={s.vs}>…</MenuItem>}
          <MenuItem value="none">{tr('noComparison')}</MenuItem>
        </TextField>
      )}
      {s.now && <Typography color="text.secondary" sx={{ fontSize: 13 }}>{span({ from: s.now.from === 'all' ? null : s.now.from, to: s.now.to })}</Typography>}
    </Paper>
  );
}
