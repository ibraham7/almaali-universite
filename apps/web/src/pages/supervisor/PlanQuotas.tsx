import { tr } from './i18n';
import { Box, LinearProgress, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { PLAN_CATEGORY_LABEL, quotaKey, quotasTotal, type PlanQuota } from '../../api/studyPlan';
import { CATEGORY_COLOR } from './planPalette';
import { CATEGORIES, REQUIREMENTS, draftHours, quotaDraftTotal, type QuotaDraft } from './quotaDraft';

const requirementName = (requirement: string) => (requirement === 'MANDATORY' ? tr('mandatory') : tr('elective'));

// جدول «عدد الساعات المعتمدة» لكل نوع متطلب، بنفس ترتيب ورقة الجامعة.
export function QuotaEditor({ draft, onChange, disabled }: { draft: QuotaDraft; onChange: (draft: QuotaDraft) => void; disabled: boolean }) {
  const total = quotaDraftTotal(draft);
  return (
    <TableContainer component={Paper} variant="outlined" sx={{ maxWidth: 760 }}>
      <Table size="small" aria-label={tr('requirementHours')}>
        <TableHead><TableRow><TableCell>{tr('requirementType')}</TableCell><TableCell>{tr('mandatory')}</TableCell><TableCell>{tr('elective')}</TableCell><TableCell>{tr('sheetTotal')}</TableCell><TableCell>{tr('sheetPercent')}</TableCell></TableRow></TableHead>
        <TableBody>
          {CATEGORIES.map((category) => {
            const own = draftHours(draft, category, 'MANDATORY') + draftHours(draft, category, 'ELECTIVE');
            const color = CATEGORY_COLOR[category];
            return (
              <TableRow key={category}>
                <TableCell sx={{ bgcolor: color.fill, color: color.ink, fontWeight: 800, borderInlineStart: `4px solid ${color.main}` }}>{PLAN_CATEGORY_LABEL[category]}</TableCell>
                {REQUIREMENTS.map((requirement) => {
                  const key = quotaKey(category, requirement);
                  return (
                    <TableCell key={key}>
                      <TextField
                        size="small" value={draft[key] ?? ''} placeholder="0" disabled={disabled}
                        onChange={(event) => onChange({ ...draft, [key]: event.target.value.replace(/\D/g, '').slice(0, 3) })}
                        slotProps={{ htmlInput: { inputMode: 'numeric', 'aria-label': `${PLAN_CATEGORY_LABEL[category]} ${requirementName(requirement)}` } }} sx={{ width: { xs: 64, sm: 96 } }}
                      />
                    </TableCell>
                  );
                })}
                <TableCell sx={{ fontWeight: 700 }}>{own}</TableCell>
                <TableCell>{total ? `${Math.round((own / total) * 100)}%` : '—'}</TableCell>
              </TableRow>
            );
          })}
          <TableRow sx={{ '& td': { fontWeight: 800, bgcolor: '#EDF4FA', color: 'primary.dark' } }}>
            <TableCell colSpan={3}>{tr('totalGraduationHours')}</TableCell><TableCell>{total}</TableCell><TableCell>{total ? '100%' : '—'}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableContainer>
  );
}

// أين وصلت الخطة من الساعات المطلوبة: الإجباري يساوي المطلوب، والاختياري المطروح لا يقل عنه.
export function QuotaBoard({ quotas }: { quotas: PlanQuota[] }) {
  if (!quotasTotal(quotas)) return <Typography variant="body2" color="text.secondary">{tr('setRequirementHoursHint')}</Typography>;
  return (
    <Box role="group" aria-label={tr('requirementHours')} sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' } }}>
      {CATEGORIES.map((category) => {
        const color = CATEGORY_COLOR[category];
        return (
          <Paper key={category} variant="outlined" sx={{ p: 1.5, borderTop: `4px solid ${color.main}` }}>
            <Typography sx={{ fontWeight: 800, color: color.ink, mb: 0.75 }}>{PLAN_CATEGORY_LABEL[category]}</Typography>
            <Stack spacing={1}>
              {quotas.filter((item) => item.category === category).map((item) => {
                const missing = item.required - item.offered;
                const extra = item.requirement === 'MANDATORY' && missing < 0;
                const state = missing > 0 ? tr('hoursMissing', { count: missing }) : extra ? tr('hoursExtra', { count: -missing }) : tr('hoursComplete');
                return (
                  <Box key={item.requirement}>
                    <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                      <Typography variant="body2">{requirementName(item.requirement)}: {tr('offeredOfRequired', { offered: item.offered, required: item.required })}</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 700, color: missing > 0 || extra ? 'error.main' : 'success.main' }}>{state}</Typography>
                    </Stack>
                    <LinearProgress variant="determinate" value={item.required ? Math.min(100, (item.offered / item.required) * 100) : 100} aria-label={`${PLAN_CATEGORY_LABEL[category]} ${requirementName(item.requirement)}`} sx={{ height: 6, borderRadius: 3, bgcolor: '#E8EDF1', '& .MuiLinearProgress-bar': { bgcolor: color.main } }} />
                  </Box>
                );
              })}
            </Stack>
          </Paper>
        );
      })}
    </Box>
  );
}
