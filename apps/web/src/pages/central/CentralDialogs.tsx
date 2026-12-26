import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, ButtonBase, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Skeleton, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import Alert from '../../components/FeedbackAlert';
import { useApi } from '../../api/useApi';
import { TONES, universityColors as C } from '../../theme/theme';
import { ALERTS, MODULES, nf, QUALITY, type CentralData, type QualityRow } from './centralLabels';

function Shell({ title, hint, onClose, children }: { title: string; hint: string; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md" dir="rtl">
      <DialogTitle sx={{ fontWeight: 800 }}>{title}<Typography color="text.secondary" sx={{ fontSize: 13 }}>{hint}</Typography></DialogTitle>
      <DialogContent>{children}</DialogContent>
      <DialogActions><Button onClick={onClose}>إغلاق</Button></DialogActions>
    </Dialog>
  );
}

export function AlertsDialog({ data, onClose }: { data: CentralData; onClose: () => void }) {
  const navigate = useNavigate();
  return (
    <Shell title="تنبيهات تحتاج متابعة" hint="اضغط على التنبيه لفتح صفحته." onClose={onClose}>
      {!data.alerts.length && <Alert inline severity="success">لا يوجد ما يحتاج متابعة الآن.</Alert>}
      <Box sx={{ display: 'grid', gap: 1 }}>
        {data.alerts.filter((a) => ALERTS[a.key]).map((a) => (
          <ButtonBase key={a.key} onClick={() => navigate(ALERTS[a.key].to)} sx={{ display: 'flex', gap: 1.5, p: 1.25, borderRadius: '12px', fontFamily: 'inherit', fontSize: 14.5, fontWeight: 600, border: `1px solid ${C.border}`, '&:hover': { borderColor: TONES.red.main } }}>
            <Box component="span" sx={{ minWidth: 40, px: 1, py: 0.25, borderRadius: '8px', fontWeight: 800, textAlign: 'center', color: TONES.red.main, bgcolor: TONES.red.soft }}>{nf.format(a.count)}</Box>
            <Box component="span" sx={{ flex: 1, textAlign: 'right' }}>{ALERTS[a.key].label}</Box><ChevronLeftRoundedIcon sx={{ color: C.textSecondary }} />
          </ButtonBase>
        ))}
      </Box>
    </Shell>
  );
}

export function ModulesDialog({ data, onClose }: { data: CentralData; onClose: () => void }) {
  const navigate = useNavigate();
  return (
    <Shell title="تقرير الوحدات" hint={`المنجز هو ما انتهى بقرار أو أُغلق. الحركة خلال آخر ${data.days} يوماً.`} onClose={onClose}>
      <TableContainer><Table size="small">
        <TableHead><TableRow>{['الوحدة', 'ما يُحسب فيها', 'الإجمالي', 'المنجز', 'المتبقي', 'النسبة', 'عمليات حديثة', 'الحالة'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
        <TableBody>{data.modules.map((m) => { const x = MODULES[m.key]; return (
          <TableRow key={m.key} hover onClick={() => navigate(x.to)} sx={{ cursor: 'pointer' }}>
            <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{x.label}</TableCell><TableCell>{x.counts}</TableCell><TableCell>{nf.format(m.total)}</TableCell><TableCell>{nf.format(m.done)}</TableCell><TableCell>{nf.format(m.total - m.done)}</TableCell>
            <TableCell>{m.percent === null ? '—' : `${m.percent}%`}</TableCell><TableCell>{nf.format(m.operations)}</TableCell><TableCell><Chip size="small" color={m.active ? 'success' : 'default'} label={m.active ? 'مستخدمة' : 'بلا حركة'} /></TableCell>
          </TableRow>
        ); })}</TableBody>
      </Table></TableContainer>
    </Shell>
  );
}

export function QualityDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate(); const { data, err } = useApi<QualityRow[]>('/central/quality');
  return (
    <Shell title="تقرير جودة البيانات" hint="سجلات ينقصها شيء أساسي. الطلاب هنا هم المستمرون وقيد استكمال التسجيل." onClose={onClose}>
      {err ? <Alert inline severity="error">{err}</Alert> : !data ? <Skeleton variant="rounded" height={260} /> : (
        <TableContainer><Table size="small">
          <TableHead><TableRow>{['النقص', 'العدد', 'من أصل', 'نسبة الاكتمال'].map((h) => <TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
          <TableBody>{data.filter((r) => QUALITY[r.key]).map((r) => (
            <TableRow key={r.key} hover onClick={() => navigate(QUALITY[r.key].to)} sx={{ cursor: 'pointer' }}>
              <TableCell sx={{ fontWeight: 600 }}>{QUALITY[r.key].label}</TableCell><TableCell sx={{ fontWeight: 800, color: r.missing ? TONES.red.main : TONES.green.main }}>{nf.format(r.missing)}</TableCell><TableCell>{nf.format(r.total)}</TableCell><TableCell>{r.percent === null ? '—' : `${r.percent}%`}</TableCell>
            </TableRow>
          ))}</TableBody>
        </Table></TableContainer>
      )}
    </Shell>
  );
}
