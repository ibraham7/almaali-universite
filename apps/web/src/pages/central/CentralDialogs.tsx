import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, Button, ButtonBase, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import Alert from '../../components/FeedbackAlert';
import { TONES, universityColors as C } from '../../theme/theme';
import { ALERTS, nf, type CentralData } from './centralLabels';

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
    <Shell title="تنبيهات تحتاج متابعة" hint="اضغط على التنبيه لعرض سجلاته." onClose={onClose}>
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
